import { PlatformError } from './errors.js';
import type { GameManifest } from './manifest.js';
import type { PluginManifest } from './plugin-manifest.js';

/**
 * Finds the assets of a game or a plugin, and returns the path of each file by its asset ID.
 *
 * The ID is the path in the `assets` folder without the file ending. For example, the file
 * `assets/cards/back.svg` has the ID `cards/back`. The ID of a plugin comes before its own assets, as
 * in `playing-cards:card-back`. Throws a `PlatformError` when two files have the same ID.
 */
export function findAssets(
  manifest: Pick<GameManifest, 'assets'> | Pick<PluginManifest, 'id' | 'assets' | 'levels'>,
  /** Paths of files in the game or the plugin, such as `assets/board.png`. */
  files: readonly string[],
): Readonly<Record<string, string>> {
  if (manifest.assets === undefined) return {};
  const folder = `${manifest.assets.replace(/\/+$/, '')}/`;
  // A plugin has levels. A game has none, and from version 2 of game.json it has an ID too.
  const prefix = 'levels' in manifest ? `${manifest.id}:` : '';
  const assets = new Map<string, string>();
  for (const file of files) {
    const name = file.slice(folder.length);
    // Hidden files, such as .DS_Store, are not assets.
    if (!file.startsWith(folder) || /(?:^|\/)\./.test(name)) continue;
    const id = prefix + name.replace(/\.[^./]+$/, '');
    const other = assets.get(id);
    if (other !== undefined) {
      throw new PlatformError(
        'DUPLICATE_ASSET',
        `"${other}" and "${file}" have the same asset ID "${id}". Rename one of them.`,
      );
    }
    assets.set(id, file);
  }
  return Object.fromEntries(assets);
}
