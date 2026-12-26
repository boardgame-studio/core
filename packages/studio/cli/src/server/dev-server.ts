import { existsSync } from 'node:fs';
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { createServer, normalizePath, searchForWorkspaceRoot, type ViteDevServer } from 'vite';
import { gamePeers } from '../build/game-peers.js';
import { createGamePlugin, PAGES } from './game-plugin.js';
import { OpenProject, type Project } from '@boardgame-studio/studio-project';
import { StudioApi } from './api.js';
import { createProjectSource } from './game-source.js';

export interface DevServer {
  answer(request: IncomingMessage, response: ServerResponse): void;
  /** Connects a websocket, such as the one that loads the game again after a change. */
  connect(request: IncomingMessage, socket: Duplex, head: Buffer): void;
  close(): Promise<void>;
}

export interface DevServerOptions {
  /** The port of the Studio. The page of the game connects to it. */
  readonly studioPort: number;
}

/** Starts the server of one game. It has no port: the Studio gives it the requests. */
export async function startDevServer(
  project: Project,
  { studioPort }: DevServerOptions,
): Promise<DevServer> {
  const { folder, manifest } = project;
  const openProject = new OpenProject(project);
  const api = new StudioApi(createProjectSource(openProject));
  // It never listens. Vite finds the websockets here.
  const sockets = createHttpServer();
  const server: ViteDevServer = await createServer({
    // The game has no Vite config of its own, also when another tool left one in its folder.
    configFile: false,
    root: folder,
    // Not in `node_modules`: the games of a repository would share it, and a sandbox protects it.
    cacheDir: path.join(folder, '.bgs/cache'),
    appType: 'custom',
    clearScreen: false,
    logLevel: 'warn',
    plugins: [
      createGamePlugin(openProject, api),
      // A package linked from outside the workspace gets the game's copies of its peers.
      gamePeers(searchForWorkspaceRoot(folder), () => peerAnchors(openProject)),
    ],
    // A plugin from another folder can have its own copies. The game page must contain only one.
    resolve: {
      dedupe: ['@boardgame-studio/sdk', '@boardgame-studio/renderer-protocol'],
    },
    server: {
      middlewareMode: true,
      // The Studio shows mistakes in the code.
      hmr: { overlay: false },
      // The page reaches this server through the Studio.
      ws: { clientPort: studioPort, server: sockets },
      fs: { allow: [searchForWorkspaceRoot(folder), PAGES] },
      watch: { ignored: ['**/.bgs/**'] },
    },
    optimizeDeps: {
      // Found early, so that the page does not load twice at the first start. In a game with a core
      // package, only the core depends on the SDK, and Vite finds it there through the rules.
      include: canResolve(folder, '@boardgame-studio/sdk') ? ['@boardgame-studio/sdk'] : [],
      entries: [
        manifest.rules,
        manifest.clients.flatMap(({ module }) => module ?? []),
        // A renderer package can be outside the game folder.
        project.renderers.flatMap(({ entry }) => (entry === null ? [] : normalizePath(entry))),
        manifest.bots ?? [],
        manifest.tutorial ?? [],
      ].flat(),
    },
  });
  return toDevServer(server, sockets, api);
}

/** Makes a server from its parts, without a port. */
export function toDevServer(
  vite: ViteDevServer,
  sockets: ReturnType<typeof createHttpServer>,
  api: StudioApi,
): DevServer {
  return {
    answer: (request, response) => {
      vite.middlewares(request, response);
    },
    connect: (request, socket, head) => {
      sockets.emit('upgrade', request, socket, head);
    },
    close: () => {
      // Open event streams would keep the Studio alive.
      api.close();
      return vite.close();
    },
  };
}

/** The game's own modules, whose folders hold its copies of the peer dependencies. */
function peerAnchors({ folder, renderers }: Project): string[] {
  return [
    ...renderers.flatMap(({ entry }) => (entry === null ? [] : [entry])),
    path.join(folder, 'package.json'),
  ];
}

/** Whether a package is installed for a folder, in its `node_modules` or one above. */
function canResolve(folder: string, name: string): boolean {
  for (let place = folder; ; place = path.dirname(place)) {
    if (existsSync(path.join(place, 'node_modules', name, 'package.json'))) return true;
    if (path.dirname(place) === place) return false;
  }
}
