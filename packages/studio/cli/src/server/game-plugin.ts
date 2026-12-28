import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isStandardPlace } from '@boardgame-studio/sdk';
import { normalizePath, type Plugin, type ViteDevServer } from 'vite';
import {
  listAssets,
  type AssetFile,
  getCodeVersion,
  type OpenProject,
  MANIFEST,
  PLUGIN_MANIFEST,
  getRealPath,
} from '@boardgame-studio/studio-project';
import type { StudioApi } from './api.js';

const SDK = '@boardgame-studio/sdk';
/** Starts the page. It works also when the code of the game has mistakes. */
export const START = 'virtual:bgs/start';
/** Everything from the game folder. */
export const GAME = 'virtual:bgs/game';
/** The worker in which the bots of the game think. */
export const BOT_WORKER = 'virtual:bgs/bot-worker';
/** Vite finds virtual modules at this address. */
const START_URL = `/@id/__x00__${START}`;

/** The prebuilt pages of this package. */
export const PAGES = normalizePath(
  getRealPath(fileURLToPath(new URL('../../pages', import.meta.url))),
);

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
    const entry = moduleGraph.getModuleById(`\0${GAME}`);
    if (entry) moduleGraph.invalidateModule(entry);
    hot.send({ type: 'full-reload' });
  };

  /** Handles the files that Vite does not know, because no module imports them. */
  const handleChange = (event: 'add' | 'change' | 'unlink', file: string) => {
    const { manifest, plugins } = project;
    const own = normalizePath(path.relative(folder, file));
    // A guide has its title in its text. For the other parts, only their place matters.
    const isPlaced =
      manifest.manifestVersion === 4 &&
      (event === 'change' ? own.startsWith('docs/guides/') : isStandardPlace(own));
    const isPartOf = (place: string, manifestName: string, assets: string | undefined) => {
      const name = normalizePath(path.relative(place, file));
      return name === manifestName || (assets !== undefined && name.startsWith(`${assets}/`));
    };
    if (
      isPlaced ||
      isPartOf(folder, MANIFEST, manifest.assets) ||
      plugins.some((plugin) => isPartOf(plugin.folder, PLUGIN_MANIFEST, plugin.manifest.assets))
    ) {
      project.refreshSoon();
    }
  };

  /**
   * A plugin or a renderer package can be anywhere on the computer, and Vite gives access only to
   * known folders.
   */
  const openPlugins = (server: ViteDevServer) => {
    const { allow } = server.config.server.fs;
    for (const plugin of project.plugins) {
      if (!allow.includes(plugin.folder)) allow.push(plugin.folder);
      const { assets } = plugin.manifest;
      server.watcher.add(
        [PLUGIN_MANIFEST, assets ?? []].flat().map((name) => path.join(plugin.folder, name)),
      );
    }
    for (const { folder: place } of project.renderers) {
      if (place !== null && !allow.includes(place)) allow.push(place);
    }
  };

  return {
    name: 'bgs:game',

    resolveId(id, importer) {
      if (id === START || id === GAME || id === BOT_WORKER) return `\0${id}`;
      // The game and the page must use the same copy of the SDK.
      if (id === SDK && importer !== undefined && normalizePath(importer).startsWith(PAGES)) {
        return this.resolve(id, path.join(project.coreFolder, 'package.json'), { skipSelf: true });
      }
      return null;
    },

    load(id) {
      if (id === `\0${START}`) return START_CODE;
      if (id === `\0${BOT_WORKER}`) {
        const { bots } = project.manifest;
        return [
          `import { serveBots } from ${JSON.stringify(`/@fs/${PAGES}/game/bot-worker.js`)};`,
          bots === undefined
            ? 'serveBots({}, self);'
            : `import * as bots from ${JSON.stringify(`/${bots}`)};\nserveBots(bots, self);`,
        ].join('\n');
      }
      if (id !== `\0${GAME}`) return null;
      const assets = Object.entries(listAssets(project)).map(([asset, file]) => [
        asset,
        getAssetUrl(file),
      ]);
      const { manifest, renderers } = project;
      const { rules, bots, tutorial, metrics } = manifest;
      // A renderer loads only when the page uses it.
      const list = renderers.map(
        ({ name, kind, specifier }) =>
          `{ name: ${JSON.stringify(name)}, kind: ${JSON.stringify(kind)}, load: () => import(${JSON.stringify(specifier)}) }`,
      );
      return [
        `export * as rules from ${JSON.stringify(`/${rules}`)};`,
        `export const renderers = [${list.join(', ')}];`,
        bots === undefined
          ? 'export const bots = null;'
          : `export * as bots from ${JSON.stringify(`/${bots}`)};\nexport const botWorker = ${JSON.stringify(`/@id/__x00__${BOT_WORKER}`)};`,
        tutorial === undefined
          ? 'export const tutorial = null;'
          : `export * as tutorial from ${JSON.stringify(`/${tutorial}`)};`,
        metrics === undefined
          ? 'export const metrics = null;'
          : `export const metrics = () => import(${JSON.stringify(`/${metrics}`)});`,
        `export const manifest = ${JSON.stringify(manifest)};`,
        `export const assets = ${JSON.stringify(Object.fromEntries(assets))};`,
      ].join('\n');
    },

    configureServer(server) {
      for (const event of ['add', 'change', 'unlink'] as const) {
        server.watcher.on(event, (file: string) => {
          handleChange(event, file);
        });
      }
      openPlugins(server);
      project.onChange(() => {
        openPlugins(server);
        reload(server);
      });
      // Any change can make the code differ from its commit.
      server.watcher.on('all', () => {
        api.announceChange();
      });
      const answer = async (request: IncomingMessage, response: ServerResponse) => {
        if (await api.handle(request, response)) return true;
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');
        if (pathname !== GAME_PAGE_URL) return false;
        // The page loads the code now, so the commit fits only when nothing has changed since.
        const code = await getCodeVersion(folder);
        const commit = code && !code.hasChanges ? code.commit : null;
        const html = await server.transformIndexHtml(
          pathname,
          createHtml(project.manifest.name, commit),
        );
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

function getAssetUrl({ plugin, path: file }: AssetFile): string {
  const place = plugin
    ? `/@fs/${normalizePath(plugin.folder).replace(/^\//, '')}/${file}`
    : `/${file}`;
  // Vite reads the address with `decodeURI`, which does not know `%2B`. Package managers use folders
  // with a plus.
  return encodeURI(place).replaceAll('?', '%3F').replaceAll('#', '%23');
}

export const START_CODE = `
import { openGamePage } from ${JSON.stringify(`/@fs/${PAGES}/game/game-page.js`)};
const buildErrors = [];
let report = (message) => buildErrors.push(message);
import.meta.hot?.on('vite:error', ({ err }) => {
  const place = err.loc ? '\\n' + err.loc.file + ':' + err.loc.line : err.id ? '\\n' + err.id : '';
  report([err.message + place, err.frame].filter(Boolean).join('\\n'));
});
openGamePage({
  stage: document.querySelector('#stage'),
  studioOrigin: 'http://localhost:' + location.port,
  commit: document.documentElement.dataset.commit ?? null,
  load: () => import(${JSON.stringify(GAME)}),
  onBuildError(listener) {
    report = listener;
    buildErrors.forEach(listener);
  },
});
`;

export function createHtml(name: string, commit: string | null): string {
  const title = name.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
  return `<!doctype html>
<html lang="en"${commit === null ? '' : ` data-commit="${commit}"`}>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <link rel="icon" href="data:," />
    <style>
      html, body { margin: 0; height: 100%; overflow: hidden; }
      #stage { height: 100dvh; }
    </style>
    <script type="module" src="${START_URL}"></script>
  </head>
  <body><main id="stage"></main></body>
</html>
`;
}
