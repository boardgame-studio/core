import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin, type ViteDevServer } from 'vite';
import { listAssets } from './assets.js';
import { checkFiles, readManifest, type Project } from './project.js';

const SDK = '@boardgame-studio/game-sdk';
const ENTRY = 'virtual:bgs/game';
/** Vite finds virtual modules at this address. */
const ENTRY_URL = `/@id/__x00__${ENTRY}`;

/** The prebuilt pages, next to `dist/` in this package. */
export const PAGES = normalizePath(fileURLToPath(new URL('../pages', import.meta.url)));

export const GAME_PAGE_URL = '/bgs/game';

/** Serves the page that runs the game, and loads it again when a file of the game changes. */
export function createGamePlugin({ folder, manifest: firstManifest }: Project): Plugin {
  let manifest = firstManifest;

  const reload = (server: ViteDevServer) => {
    const { moduleGraph } = server.environments.client;
    const entry = moduleGraph.getModuleById(`\0${ENTRY}`);
    if (entry) moduleGraph.invalidateModule(entry);
    server.environments.client.hot.send({ type: 'full-reload' });
  };

  /** Handles the files that Vite does not know, because no module imports them. */
  const handleChange = (server: ViteDevServer, file: string) => {
    const name = normalizePath(path.relative(folder, file));
    const isManifest = name === 'game.json';
    if (!isManifest && !name.startsWith(`${manifest.assets ?? '\0'}/`)) return;
    try {
      if (isManifest) {
        const next = readManifest(folder);
        checkFiles(folder, next);
        manifest = next;
      }
      listAssets({ folder, manifest });
      reload(server);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      server.config.logger.error(message);
      server.environments.client.hot.send({ type: 'error', err: { message, stack: '' } });
    }
  };

  return {
    name: 'bgs:game',

    resolveId(id, importer) {
      if (id === ENTRY) return `\0${id}`;
      // The game and the page must use the same copy of the SDK.
      if (id === SDK && importer !== undefined && normalizePath(importer).startsWith(PAGES)) {
        return this.resolve(id, path.join(folder, 'package.json'), { skipSelf: true });
      }
      return null;
    },

    load(id) {
      if (id !== `\0${ENTRY}`) return null;
      const assets = Object.entries(listAssets({ folder, manifest })).map(([asset, file]) => [
        asset,
        `/${file.split('/').map(encodeURIComponent).join('/')}`,
      ]);
      const { rules, presentation } = manifest;
      return [
        `import { startGamePage } from ${JSON.stringify(`/@fs/${PAGES}/game/game-page.js`)};`,
        `import * as rules from ${JSON.stringify(`/${rules}`)};`,
        presentation === undefined
          ? 'const presentation = null;'
          : `import * as presentation from ${JSON.stringify(`/${presentation}`)};`,
        `const manifest = ${JSON.stringify(manifest)};`,
        `const assets = ${JSON.stringify(Object.fromEntries(assets))};`,
        `void startGamePage({ manifest, rules, presentation, assets }, document.querySelector('#stage'));`,
      ].join('\n');
    },

    configureServer(server) {
      for (const event of ['add', 'change', 'unlink'] as const) {
        server.watcher.on(event, (file: string) => {
          handleChange(server, file);
        });
      }
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (url.pathname === '/') {
          response.writeHead(302, { location: GAME_PAGE_URL }).end();
          return;
        }
        if (url.pathname !== GAME_PAGE_URL) {
          next();
          return;
        }
        server
          .transformIndexHtml(url.pathname, createHtml(manifest.name))
          .then((html) => {
            response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
          })
          .catch(next);
      });
    },
  };
}

function createHtml(name: string): string {
  const title = name.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; }
      #stage { height: 100dvh; }
    </style>
    <script type="module" src="${ENTRY_URL}"></script>
  </head>
  <body><main id="stage"></main></body>
</html>
`;
}
