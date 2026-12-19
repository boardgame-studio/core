import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { GameManifest, RendererEntry } from '@boardgame-studio/game-sdk';
import { Problem } from '../problem.js';
import { findPackage } from './find-package.js';
import { getRealPath } from './real-path.js';

/** A renderer of a game, as it is installed. */
export interface InstalledRenderer {
  readonly name: string;
  readonly kind: RendererEntry['kind'];
  /**
   * What the page of the game imports: a path in the game folder, such as
   * `/src/presentation/index.ts`, or the name of the package.
   */
  readonly specifier: string;
  /** The real place of a renderer package. It can be outside of the game folder. */
  readonly folder: string | null;
  /**
   * The file that a renderer package starts with, if it can be found. The server looks at it early
   * for the packages that the renderer imports, so that the page does not load twice.
   */
  readonly entry: string | null;
}

/**
 * Finds the renderers that a game lists. A module of the game folder is checked with the other
 * files. Throws a `Problem` that says what to do.
 */
export function readRenderers(folder: string, { renderers }: GameManifest): InstalledRenderer[] {
  return renderers.map(({ name, kind, module, package: packageName }) => {
    if (module !== undefined) {
      return { name, kind, specifier: `/${module}`, folder: null, entry: null };
    }
    const installed = packageName === undefined ? null : findPackage(folder, packageName);
    if (!installed) {
      throw new Problem(
        `The renderer "${name}" is in the package "${packageName ?? ''}", which is not installed.\nAdd it to package.json, and install the dependencies, for example with: pnpm add ${packageName ?? ''}`,
      );
    }
    const place = getRealPath(installed.folder);
    return { name, kind, specifier: packageName ?? '', folder: place, entry: findEntry(place) };
  });
}

/** Reads the main file of a package from its `package.json`, as a browser build would. */
function findEntry(folder: string): string | null {
  const { exports, module, main } = JSON.parse(
    readFileSync(path.join(folder, 'package.json'), 'utf8'),
  ) as { readonly exports?: unknown; readonly module?: unknown; readonly main?: unknown };
  const root: unknown =
    typeof exports === 'object' && exports !== null && '.' in exports ? exports['.'] : exports;
  const pick = (value: unknown): string | null => {
    if (typeof value === 'string') return value;
    if (typeof value !== 'object' || value === null) return null;
    const conditions = value as Record<string, unknown>;
    for (const name of ['development', 'browser', 'import', 'default']) {
      const found = pick(conditions[name]);
      if (found !== null) return found;
    }
    return null;
  };
  const file = pick(root) ?? pick(module) ?? pick(main);
  if (file === null) return null;
  const absolute = path.join(folder, file);
  return existsSync(absolute) ? absolute : null;
}
