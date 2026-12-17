import { createServer, searchForWorkspaceRoot, type ViteDevServer } from 'vite';
import { createGamePlugin, PAGES } from './game-plugin.js';
import { OpenProject } from '../project/open-project.js';
import type { Project } from '../project/read-project.js';
import { StudioApi } from './api.js';

export interface DevServer {
  /** The address of the Studio. */
  readonly url: string;
  close(): Promise<void>;
}

export interface DevServerOptions {
  /** The next free port is used when this one is busy. */
  readonly port: number;
  /** The address of the list with all games. */
  readonly gamesUrl: string;
}

/** Starts the server of one game. Only this computer can reach it. */
export async function startDevServer(
  project: Project,
  { port, gamesUrl }: DevServerOptions,
): Promise<DevServer> {
  const { folder, manifest } = project;
  const openProject = new OpenProject(project);
  const api = new StudioApi(openProject, gamesUrl);
  const server: ViteDevServer = await createServer({
    // The game has no Vite config of its own, also when another tool left one in its folder.
    configFile: false,
    root: folder,
    appType: 'custom',
    clearScreen: false,
    logLevel: 'warn',
    plugins: [createGamePlugin(openProject, api)],
    // A plugin from another folder can have its own copies. The game page must contain only one.
    resolve: {
      dedupe: [
        '@boardgame-studio/game-sdk',
        '@boardgame-studio/presentation-contract',
        '@boardgame-studio/presentation-sdk',
      ],
    },
    server: {
      host: '127.0.0.1',
      port,
      // The Studio shows mistakes in the code.
      hmr: { overlay: false },
      fs: { allow: [searchForWorkspaceRoot(folder), PAGES] },
      watch: { ignored: ['**/.bgs/**'] },
    },
    optimizeDeps: {
      // Found early, so that the page does not load twice at the first start.
      include: ['@boardgame-studio/game-sdk'],
      entries: [manifest.rules, manifest.presentation ?? [], manifest.agents ?? []].flat(),
    },
  });
  await server.listen();
  const address = server.httpServer?.address();
  const usedPort = typeof address === 'object' && address ? address.port : port;
  return {
    url: `http://localhost:${usedPort}/`,
    close: () => {
      // Open event streams would keep the server alive.
      api.close();
      return server.close();
    },
  };
}
