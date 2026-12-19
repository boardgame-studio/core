import {
  findAssets,
  parseManifest,
  parsePluginManifest,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameManifest,
  type PluginManifest,
} from '@boardgame-studio/sdk';
import type { GamePresentationAdapter } from '@boardgame-studio/scene-sdk';

/** The page knows no game, so it knows nothing about their types either. */
export interface LoadedGame {
  readonly manifest: GameManifest;
  readonly rules: GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
  readonly adapter: GamePresentationAdapter<unknown, GameCommand, GameEvent, unknown>;
  /** The address of each asset by its ID. */
  readonly assets: Readonly<Record<string, string>>;
}

const FOLDER = '../../../packages/game-examples/';
const PLUGINS = '../../../plugins/';

const manifests = import.meta.glob<unknown>('../../../packages/game-examples/*/game.json', {
  eager: true,
  import: 'default',
});
// The manifest of each game says where its rules and renderers are, in its own layout.
const modules = import.meta.glob<unknown>(
  ['../../../packages/game-examples/**/src/**/index.ts', '!**/node_modules/**'],
  { import: 'default' },
);
const rules = modules as Record<string, () => Promise<LoadedGame['rules']>>;
const adapters = modules as Record<string, () => Promise<LoadedGame['adapter']>>;
const plugins = import.meta.glob<unknown>('../../../plugins/*/plugin.json', {
  eager: true,
  import: 'default',
});
const files = import.meta.glob<string>(
  [
    '../../../packages/game-examples/**/assets/**/*',
    '../../../plugins/*/assets/**/*',
    '!**/node_modules/**',
  ],
  { eager: true, query: '?url', import: 'default' },
);

/** The folder of each reference game. */
export const gameNames: readonly string[] = Object.keys(manifests).map(
  (file) => file.slice(FOLDER.length).split('/')[0] ?? '',
);

export async function loadGame(name: string): Promise<LoadedGame> {
  const folder = `${FOLDER}${name}/`;
  const parsed = parseManifest(manifests[`${folder}game.json`]);
  if (!parsed.ok) throw new Error(`The manifest of "${name}" is not valid.`);
  const { manifest } = parsed;
  const load = <Module>(
    modules: Record<string, () => Promise<Module>>,
    file = '',
  ): Promise<Module> => {
    const module = modules[folder + file];
    if (!module) throw new Error(`"${name}" has no file "${file}".`);
    return module();
  };
  const [game, adapter] = await Promise.all([
    load(rules, manifest.rules),
    // The playground shows the default renderer, from a module of the game folder.
    load(adapters, manifest.renderers[0]?.module),
  ]);
  const assets = {
    ...getAssets(folder, manifest),
    ...Object.assign({}, ...manifest.plugins.map(getPluginAssets)),
  } as Record<string, string>;
  return { manifest, rules: game, adapter, assets };
}

/** The plugins of the reference games are in this repository, in a folder without `plugin-`. */
function getPluginAssets(packageName: string): Record<string, string> {
  const folder = `${PLUGINS}${(packageName.split('/').at(-1) ?? '').replace(/^plugin-/, '')}/`;
  const parsed = parsePluginManifest(plugins[`${folder}plugin.json`]);
  if (!parsed.ok) throw new Error(`The manifest of "${packageName}" is not valid.`);
  return getAssets(folder, parsed.manifest);
}

function getAssets(
  folder: string,
  manifest: GameManifest | PluginManifest,
): Record<string, string> {
  const paths = Object.keys(files).flatMap((file) =>
    file.startsWith(folder) ? [file.slice(folder.length)] : [],
  );
  return Object.fromEntries(
    Object.entries(findAssets(manifest, paths)).map(([id, path]) => [
      id,
      files[folder + path] ?? '',
    ]),
  );
}
