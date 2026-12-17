import {
  findAssets,
  parseManifest,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameManifest,
} from '@boardgame-studio/game-sdk';
import type { GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';

/** The page knows no game, so it knows nothing about their types either. */
export interface LoadedGame {
  readonly manifest: GameManifest;
  readonly rules: GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
  readonly adapter: GamePresentationAdapter<unknown, GameCommand, GameEvent, unknown>;
  /** The address of each asset by its ID. */
  readonly assets: Readonly<Record<string, string>>;
}

const FOLDER = '../../../packages/game-examples/';

const manifests = import.meta.glob<unknown>('../../../packages/game-examples/*/game.json', {
  eager: true,
  import: 'default',
});
const rules = import.meta.glob<LoadedGame['rules']>(
  '../../../packages/game-examples/*/src/rules/index.ts',
  { import: 'default' },
);
const adapters = import.meta.glob<LoadedGame['adapter']>(
  '../../../packages/game-examples/*/src/presentation/index.ts',
  { import: 'default' },
);
const files = import.meta.glob<string>('../../../packages/game-examples/*/assets/**/*', {
  eager: true,
  query: '?url',
  import: 'default',
});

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
    load(adapters, manifest.presentation),
  ]);
  const paths = Object.keys(files).flatMap((file) =>
    file.startsWith(folder) ? [file.slice(folder.length)] : [],
  );
  const assets = Object.entries(findAssets(manifest, paths)).map(
    ([id, path]) => [id, files[folder + path] ?? ''] as const,
  );
  return { manifest, rules: game, adapter, assets: Object.fromEntries<string>(assets) };
}
