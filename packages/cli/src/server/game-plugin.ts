import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin, type ViteDevServer } from 'vite';
import { listAssets } from '../project/assets.js';
import type { OpenProject } from '../project/open-project.js';
import type { StudioApi } from './api.js';
import { serveStudio } from './studio-pages.js';

const SDK = '@boardgame-studio/game-sdk';
const ENTRY = 'virtual:bgs/game';
/** Vite finds virtual modules at this address. */
const ENTRY_URL = `/@id/__x00__${ENTRY}`;

/** The prebuilt pages of this package. */
export const PAGES = normalizePath(fileURLToPath(new URL('../../pages', import.meta.url)));

export const GAME_PAGE_URL = '/bgs/game';

/** Serves the page that runs the game, and loads it again when a file of the game changes. */
export function createGamePlugin(project: OpenProject, api: StudioApi): Plugin {
  const { folder } = project;

  const reload = (server: ViteDevServer) => {
    const { moduleGraph, hot } = server.environments.client;
    const { problem } = project;
    if (problem !== null) {
      // The Studio shows it, and the game continues with the last good manifest.
      server.config.logger.error(problem);
      return;
    }
    const entry = moduleGraph.getModuleById(`\0${ENTRY}`);
    if (entry) moduleGraph.invalidateModule(entry);
    hot.send({ type: 'full-reload' });
  };

  /** Handles the files that Vite does not know, because no module imports them. */
  const handleChange = (file: string) => {
    const name = normalizePath(path.relative(folder, file));
    const { assets } = project.manifest;
    if (name === 'game.json' || (assets !== undefined && name.startsWith(`${assets}/`))) {
      project.refresh();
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
      const assets = Object.entries(listAssets(project)).map(([asset, file]) => [
        asset,
        `/${file.split('/').map(encodeURIComponent).join('/')}`,
      ]);
      const { manifest } = project;
      const { rules, presentation, agents } = manifest;
      return [
        `import { startGamePage } from ${JSON.stringify(`/@fs/${PAGES}/game/game-page.js`)};`,
        `import * as rules from ${JSON.stringify(`/${rules}`)};`,
        presentation === undefined
          ? 'const presentation = null;'
          : `import * as presentation from ${JSON.stringify(`/${presentation}`)};`,
        agents === undefined
          ? 'const agents = null;'
          : `import * as agents from ${JSON.stringify(`/${agents}`)};`,
        `const manifest = ${JSON.stringify(manifest)};`,
        `const assets = ${JSON.stringify(Object.fromEntries(assets))};`,
        `startGamePage({ manifest, rules, presentation, agents, assets }, {
          stage: document.querySelector('#stage'),
          studioOrigin: 'http://localhost:' + location.port,
        });`,
      ].join('\n');
    },

    configureServer(server) {
      for (const event of ['add', 'change', 'unlink'] as const) {
        server.watcher.on(event, handleChange);
      }
      project.onChange(() => {
        reload(server);
      });
      const answer = async (request: IncomingMessage, response: ServerResponse) => {
        if (await api.handle(request, response)) return true;
        if (await serveStudio(request, response)) return true;
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');
        if (pathname !== GAME_PAGE_URL) return false;
        const html = await server.transformIndexHtml(pathname, createHtml(project.manifest.name));
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
        return true;
      };
      server.middlewares.use((request, response, next) => {
        answer(request, response).then((isDone) => {
          if (!isDone) next();
        }, next);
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
