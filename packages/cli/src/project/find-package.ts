import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface InstalledPackage {
  /** It can be a link to another place. */
  readonly folder: string;
  readonly version: string;
}

/**
 * Finds an installed package, as the browser build does. It can also be in a folder above, in a
 * repository with several games.
 */
export function findPackage(folder: string, name: string): InstalledPackage | null {
  // `require.resolve` also looks at NODE_PATH, which pnpm sets, but the browser build does not.
  const found = path.join(folder, 'node_modules', name);
  const file = path.join(found, 'package.json');
  if (existsSync(file)) return { folder: found, version: readVersion(file) };
  const parent = path.dirname(folder);
  return parent === folder ? null : findPackage(parent, name);
}

/** A package that is not published does not need a version. */
export function readVersion(file: string | URL): string {
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as { readonly version?: string };
  return version ?? '0.0.0';
}
