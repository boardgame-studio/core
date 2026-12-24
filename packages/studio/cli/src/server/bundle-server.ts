import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, searchForWorkspaceRoot, type Plugin, type ViteDevServer } from 'vite';
import { toGameManifest, type Bundle } from '@boardgame-studio/studio-project';
import { StudioApi } from './api.js';
import type { DevServer, DevServerOptions } from './dev-server.js';
import { GAME_SERVER_HOST } from './forward.js';
import {
  BOT_WORKER,
  createHtml,
  GAME,
  GAME_PAGE_URL,
  PAGES,
  START,
  START_CODE,
} from './game-plugin.js';
import { createBundleSource } from './game-source.js';

/**
 * Starts the server of a game bundle, as the server of a game folder does for the Studio. It serves
 * the files of the bundle as they are; the page of the game uses the SDK of this command.
 */
export async function startBundleServer(
  bundle: Bundle,
  { studioPort }: DevServerOptions,
): Promise<DevServer> {
  const api = new StudioApi(createBundleSource(bundle));
  const server: ViteDevServer = await createServer({
    configFile: false,
    root: bundle.folder,
    appType: 'custom',
    clearScreen: false,
    logLevel: 'warn',
    plugins: [createBundlePlugin(bundle, api)],
    server: {
      host: GAME_SERVER_HOST,
      port: 0,
      hmr: { overlay: false },
      ws: { clientPort: studioPort },
      fs: { allow: [bundle.folder, PAGES, searchForWorkspaceRoot(PAGES)] },
      // A bundle does not change.
      watch: null,
    },
    // The bundle holds its packages, and the page finds the SDK of this command when it starts.
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (typeof address !== 'object' || !address) {
    throw new Error('The server of the bundle has no port.');
  }
  return {
    port: address.port,
    close: () => {
      api.close();
      return server.close();
    },
  };
}

/** The modules that the page of the game imports, made from the manifest of the bundle. */
function createBundlePlugin(bundle: Bundle, api: StudioApi): Plugin {
  const { manifest } = bundle;
  const url = (file: string) => JSON.stringify(`/${file}`);
  return {
    name: 'bgs:bundle',

    resolveId(id) {
      return id === START || id === GAME || id === BOT_WORKER ? `\0${id}` : null;
    },

    load(id) {
      if (id === `\0${START}`) return START_CODE;
      if (id === `\0${BOT_WORKER}`) {
        return [
          `import { serveBots } from ${JSON.stringify(`/@fs/${PAGES}/game/bot-worker.js`)};`,
          manifest.bots === null
            ? 'serveBots({}, self);'
            : `import * as bots from ${url(manifest.bots)};\nserveBots(bots, self);`,
        ].join('\n');
      }
      if (id !== `\0${GAME}`) return null;
      const renderers = manifest.clients.map(
        ({ name, kind, entry }) =>
          `{ name: ${JSON.stringify(name)}, kind: ${JSON.stringify(kind)}, load: () => import(${url(entry)}) }`,
      );
      const assets = Object.fromEntries(
        Object.entries(manifest.assets).map(([asset, file]) => [asset, encodeURI(`/${file}`)]),
      );
      return [
        `export * as rules from ${url(manifest.rules)};`,
        `export const renderers = [${renderers.join(', ')}];`,
        manifest.bots === null
          ? 'export const bots = null;'
          : `export * as bots from ${url(manifest.bots)};\nexport const botWorker = ${JSON.stringify(`/@id/__x00__${BOT_WORKER}`)};`,
        manifest.tutorial === undefined
          ? 'export const tutorial = null;'
          : `export * as tutorial from ${url(manifest.tutorial)};`,
        `export const manifest = ${JSON.stringify(toGameManifest(bundle))};`,
        `export const assets = ${JSON.stringify(assets)};`,
      ].join('\n');
    },

    configureServer(server) {
      const answer = async (request: IncomingMessage, response: ServerResponse) => {
        if (await api.handle(request, response)) return true;
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');
        if (pathname === GAME_PAGE_URL) {
          const html = await server.transformIndexHtml(pathname, createHtml(manifest.name, null));
          response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
          return true;
        }
        // Only the files of the manifest are served from the bundle, not what the Studio keeps there.
        return pathname.split('/').includes('.bgs') ? (response.writeHead(404).end(), true) : false;
      };
      server.middlewares.use((request, response, next) => {
        answer(request, response).then((isDone) => {
          if (!isDone) next();
        }, next);
      });
    },
  };
}
