import { createServer, searchForWorkspaceRoot, type ViteDevServer } from 'vite';
import { createGamePlugin, PAGES } from './game-plugin.js';
import type { Project } from './project.js';

export interface DevServer {
  /** The address of the Studio. */
  readonly url: string;
  openBrowser(): void;
  close(): Promise<void>;
}

export interface DevServerOptions {
  /** The next free port is used when this one is busy. */
  readonly port: number;
}

/** Starts the local server. Only this computer can reach it. */
export async function startDevServer(
  project: Project,
  { port }: DevServerOptions,
): Promise<DevServer> {
  const { folder, manifest } = project;
  const server: ViteDevServer = await createServer({
    // The game has no Vite config of its own, also when another tool left one in its folder.
    configFile: false,
    root: folder,
    appType: 'custom',
    clearScreen: false,
    logLevel: 'warn',
    plugins: [createGamePlugin(project)],
    server: {
      host: '127.0.0.1',
      port,
      fs: { allow: [searchForWorkspaceRoot(folder), PAGES] },
      watch: { ignored: ['**/.bgs/**'] },
    },
    optimizeDeps: {
      // Found early, so that the page does not load twice at the first start.
      include: ['@boardgame-studio/game-sdk'],
      entries: [manifest.rules, manifest.presentation ?? []].flat(),
    },
  });
  await server.listen();
  const address = server.httpServer?.address();
  const usedPort = typeof address === 'object' && address ? address.port : port;
  return {
    url: `http://localhost:${usedPort}/`,
    openBrowser: () => {
      server.openBrowser();
    },
    close: () => server.close(),
  };
}
