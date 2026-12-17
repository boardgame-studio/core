import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  addFolderSchema,
  GAMES_PAGE,
  type LibraryFolder,
  type OpenedGame,
} from '@boardgame-studio/studio-protocol';
import { describeGame, findGames } from '../project/find-games.js';
import type { Library } from '../project/library.js';
import { readProject, type Project } from '../project/read-project.js';
import { startDevServer, type DevServer } from './dev-server.js';
import { answerRequest, HttpError, isApiRequest, notFound, readJson, sendJson } from './http.js';
import { serveStudio } from './studio-pages.js';

export interface StudioServer {
  /** The address of the list with all games. */
  readonly url: string;
  /** Starts the server of a game, unless it runs already. Returns its address. */
  openGame(project: Project): Promise<string>;
  /** Also stops the servers of the games. */
  close(): Promise<void>;
}

/** Starts the one Studio for all games of a developer. Only this computer can reach it. */
export async function startStudioServer(
  library: Library,
  { port }: { /** The next free port is used when this one is busy. */ readonly port: number },
): Promise<StudioServer> {
  const servers = new Map<string, Promise<DevServer>>();

  const openGame = async (project: Project): Promise<string> => {
    const { folder } = project;
    let server = servers.get(folder);
    if (!server) {
      server = startDevServer(project, { port: usedPort + 1, gamesUrl: url });
      servers.set(folder, server);
      // After a problem, the developer can try again.
      server.catch(() => servers.delete(folder));
    }
    return (await server).url;
  };

  const answerApi = async (
    request: IncomingMessage,
    response: ServerResponse,
    [resource = '', name, ...rest]: readonly string[],
  ): Promise<void> => {
    const route = `${request.method ?? ''} ${resource}`;
    if (rest.length > 0) throw notFound();
    if (route === 'GET library' && name === undefined) {
      const folders: LibraryFolder[] = library.folders.map((folder) => ({
        folder,
        games: findGames(folder).map(describeGame),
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
    } else if (route === 'POST games' && name !== undefined) {
      if (!library.folders.some((folder) => findGames(folder).includes(name))) {
        throw new HttpError(404, `${name} is not in the list of games.`);
      }
      sendJson(response, 200, { url: await openGame(readProject(name)) } satisfies OpenedGame);
    } else throw notFound();
  };

  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    if (isApiRequest(request)) {
      await answerRequest(request, response, (names) => answerApi(request, response, names));
    } else if (request.url === '/') {
      response.writeHead(302, { location: GAMES_PAGE }).end();
    } else if (!(await serveStudio(request, response, GAMES_PAGE))) {
      response.writeHead(404).end();
    }
  };

  const server = createServer((request, response) => {
    answer(request, response).catch((error: unknown) => {
      console.error(error);
      response.destroy();
    });
  });
  const usedPort = await listen(server, port);
  const url = `http://localhost:${usedPort}${GAMES_PAGE}`;
  return {
    url,
    openGame,
    close: async () => {
      server.close();
      server.closeAllConnections();
      await Promise.allSettled([...servers.values()].map(async (game) => (await game).close()));
    },
  };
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
