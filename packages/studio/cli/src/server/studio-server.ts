import { statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { BUNDLE_MANIFEST } from '@boardgame-studio/sdk';
import {
  addFolderSchema,
  KEY_NAMES,
  type KeyName,
  aiRequestSchema,
  keyRequestSchema,
  localSettingsSchema,
  API_PATH,
  GAMES_PAGE,
  getGamePage,
  readBuildId,
  readGameHost,
  type LibraryFolder,
  type LocalSettings,
} from '@boardgame-studio/studio-protocol';
import {
  describeSettings,
  removeKey,
  storeKey,
  describeGame,
  findGames,
  GameIds,
  type Library,
  isBundle,
  listBuilds,
  readBundle,
  readProject,
  type SettingsStore,
} from '@boardgame-studio/studio-project';
import { askModel, type CreateClient } from './ai.js';
import { startDevServer, type DevServer } from './dev-server.js';
import { startBundleServer } from './bundle-server.js';
import { acceptConnections } from './channel.js';
import { answerRequest, HttpError, isApiRequest, notFound, readJson, sendJson } from './http.js';
import { serveStudio } from './studio-pages.js';

export interface StudioServer {
  /** The address of the list with all games. */
  readonly url: string;
  /** Starts the server of a game, unless it runs already. Returns the address of its page. */
  /** Opens a game folder or a bundle that is already checked, and returns its page. */
  openGame(folder: string): Promise<string>;
  /** Also stops the servers of the games. */
  close(): Promise<void>;
}

/** Who a request is for, by the name that the browser used. */
type Target = { readonly kind: 'studio' } | { readonly kind: 'game'; readonly id: string };

/**
 * Starts the one Studio for all games of a developer, on one port. Only this computer can reach it.
 *
 * Each game has its own server, which gets its requests from the Studio: the page of the game at
 * `<id>.localhost`, and its API below `/api/games/<id>/`.
 */
export async function startStudioServer(
  library: Pick<Library, 'folders' | 'add' | 'remove'>,
  {
    port,
    channel,
    settings,
    createClient,
  }: {
    /** The next free port is used when this one is busy, but not with a channel. */
    readonly port: number;
    /** Brings the connections from another program, which holds the port. */
    readonly channel?: Duplex;
    readonly settings: SettingsStore;
    /** Makes the client of Anthropic. Tests give a fake one. */
    readonly createClient?: CreateClient;
  },
): Promise<StudioServer> {
  const ids = new GameIds();
  const servers = new Map<string, Promise<DevServer>>();
  /** Games that were opened directly, also when the list could not be saved. */
  const opened = new Set<string>();

  /**
   * Lists the folders with their games. The oldest folders keep their ids.
   *
   * Each game is listed once, in the first folder that contains it. A folder whose games are all
   * listed in another folder is left out, but a folder without games stays, so it can be removed.
   */
  const readLibrary = () => {
    const listed = new Set<string>();
    const folders = library.folders.flatMap((folder) => {
      const all = findGames(folder);
      const games = all.filter((game) => !listed.has(game));
      for (const game of games) listed.add(game);
      return all.length > 0 && games.length === 0 ? [] : [{ folder, games }];
    });
    ids.assign(folders.toReversed().flatMap(({ games }) => games));
    return folders;
  };

  /** Returns the folder of a game in the list, or of one of its builds, or `null`. */
  const findGame = (id: string): string | null => {
    const games = new Set([...readLibrary().flatMap(({ games }) => games), ...opened]);
    const folder = ids.folderOf(id);
    if (folder !== null) return games.has(folder) ? folder : null;
    const named = readBuildId(id);
    const game = named && ids.folderOf(named.game);
    if (!named || game === null || !games.has(game)) return null;
    return listBuilds(game).find((build) => build.version === named.version)?.folder ?? null;
  };

  const startGame = (folder: string): Promise<DevServer> => {
    // A new build of the same version takes the place of the one before.
    const key = isBundle(folder) ? `${folder}@${readBuildTime(folder)}` : folder;
    let server = servers.get(key);
    if (!server) {
      server = Promise.resolve().then(() =>
        isBundle(folder)
          ? startBundleServer(readBundle(folder), { studioPort: usedPort })
          : startDevServer(readProject(folder), { studioPort: usedPort }),
      );
      servers.set(key, server);
      // After a problem, the developer can try again.
      server.catch(() => servers.delete(key));
    }
    return server;
  };

  const openGame = async (folder: string): Promise<string> => {
    readLibrary();
    opened.add(folder);
    const id = ids.idOf(folder);
    await startGame(folder);
    return `http://localhost:${usedPort}${getGamePage(id)}`;
  };

  /** Reads the host header. Other names are refused, so that no website can give its name this computer. */
  const readTarget = ({ headers: { host = '' } }: IncomingMessage): Target | null => {
    const found = /^([^:]+):(\d+)$/.exec(host);
    if (!found || Number(found[2]) !== usedPort) return null;
    const [, name = ''] = found;
    if (name === 'localhost') return { kind: 'studio' };
    const id = readGameHost(name);
    return id === null ? null : { kind: 'game', id };
  };

  const answerApi = async (
    request: IncomingMessage,
    response: ServerResponse,
    [resource = '', name, ...rest]: readonly string[],
  ): Promise<void> => {
    const route = `${request.method ?? ''} ${resource}`;
    if (resource === 'games' && name !== undefined && rest.length > 0) {
      const folder = findGame(name);
      if (folder === null) throw new HttpError(404, `There is no game "${name}" in the list.`);
      const server = await startGame(folder);
      const url = new URL(request.url ?? '/', 'http://localhost');
      const prefix = `${API_PATH}games/${name}/`;
      if (!url.pathname.startsWith(prefix)) throw notFound();
      request.url = `${API_PATH}${url.pathname.slice(prefix.length)}${url.search}`;
      server.answer(request, response);
    } else if (rest.length > 0) {
      throw notFound();
    } else if (route === 'GET library' && name === undefined) {
      const folders: LibraryFolder[] = readLibrary().map(({ folder, games }) => ({
        folder,
        games: games.map((game) => describeGame(game, ids.idOf(game))),
      }));
      sendJson(response, 200, folders);
    } else if (route === 'POST library' && name === undefined) {
      const parsed = addFolderSchema.safeParse(JSON.parse(await readJson(request)));
      if (!parsed.success) throw new HttpError(400, 'Give the path of a folder.');
      library.add(parsed.data.folder);
      response.writeHead(204).end();
    } else if (route === 'DELETE library' && name !== undefined) {
      library.remove(name);
      response.writeHead(204).end();
    } else if (route === 'GET settings' && name === undefined) {
      sendJson(response, 200, describeSettings(settings));
    } else if (route === 'PUT settings' && name === undefined) {
      const parsed = localSettingsSchema.partial().safeParse(JSON.parse(await readJson(request)));
      if (!parsed.success) throw new HttpError(400, readIssue(parsed.error));
      const change = Object.fromEntries(
        Object.entries(parsed.data).filter(([, value]) => value !== undefined),
      ) as Partial<LocalSettings>;
      settings.change(change);
      sendJson(response, 200, describeSettings(settings));
    } else if (resource === 'keys' && isKeyName(name)) {
      if (request.method === 'PUT') {
        const parsed = keyRequestSchema.safeParse(JSON.parse(await readJson(request)));
        if (!parsed.success) throw new HttpError(400, 'Give the key.');
        storeKey(settings, name, parsed.data.key);
      } else if (request.method === 'DELETE') {
        removeKey(settings, name);
      } else throw notFound();
      response.writeHead(204).end();
    } else if (route === 'POST ai' && name === 'messages') {
      const parsed = aiRequestSchema.safeParse(JSON.parse(await readJson(request)));
      if (!parsed.success) throw new HttpError(400, readIssue(parsed.error));
      sendJson(response, 200, await askModel(settings, parsed.data, createClient));
    } else throw notFound();
  };

  const answerGame = async (
    id: string,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    // The API is only for the Studio.
    if (isApiRequest(request)) {
      sendJson(response, 403, { message: 'Only the Studio can use this server.' });
      return;
    }
    const folder = findGame(id);
    if (folder === null) {
      response
        .writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        .end(`There is no game "${id}" in the list of the Studio.`);
      return;
    }
    let server: DevServer;
    try {
      server = await startGame(folder);
    } catch (error) {
      response
        .writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
        .end(error instanceof Error ? error.message : String(error));
      return;
    }
    server.answer(request, response);
  };

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const target = readTarget(request);
    if (target === null) {
      response.writeHead(403, { 'content-type': 'text/plain' }).end('Unknown host.');
    } else if (target.kind === 'game') {
      await answerGame(target.id, request, response);
    } else if (isApiRequest(request)) {
      await answerRequest(request, response, (names) => answerApi(request, response, names));
    } else if (request.url === '/') {
      response.writeHead(302, { location: GAMES_PAGE }).end();
    } else if (!(await serveStudio(request, response))) {
      response.writeHead(404).end();
    }
  };

  const server = createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      console.error(error);
      response.destroy();
    });
  });
  server.on('upgrade', (request: IncomingMessage, socket, head: Buffer) => {
    const target = readTarget(request);
    let folder: string | null = null;
    try {
      folder = target?.kind === 'game' ? findGame(target.id) : null;
    } catch {
      // A damaged list.
    }
    if (folder === null) {
      socket.destroy();
      return;
    }
    startGame(folder).then(
      (game) => {
        game.connect(request, socket, head);
      },
      () => socket.destroy(),
    );
  });
  const usedPort = channel ? port : await listen(server, port);
  const connections = channel ? acceptConnections(server, channel) : null;
  const url = `http://localhost:${usedPort}${GAMES_PAGE}`;
  return {
    url,
    openGame,
    close: async () => {
      server.close();
      server.closeAllConnections();
      connections?.close();
      await Promise.allSettled([...servers.values()].map(async (game) => (await game).close()));
    },
  };
}

function isKeyName(name: string | undefined): name is KeyName {
  return (KEY_NAMES as readonly (string | undefined)[]).includes(name);
}

/** Changes with each build in a folder. */
function readBuildTime(folder: string): number {
  return statSync(path.join(folder, BUNDLE_MANIFEST)).mtimeMs;
}

async function listen(server: Server, port: number): Promise<number> {
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject);
        resolve();
      });
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE' || port >= 65535) throw error;
    return listen(server, port + 1);
  }
  return (server.address() as AddressInfo).port;
}

/** The first problem of a request, for the developer. */
function readIssue({
  issues,
}: {
  readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[];
}): string {
  const [issue] = issues;
  if (!issue) return 'The request is not valid.';
  const place = issue.path.map(String).join('.');
  return place === '' ? issue.message : `${place}: ${issue.message}`;
}
