import { realpathSync } from 'node:fs';

/**
 * Returns the one true spelling of a path, without links and without short names such as
 * `RUNNER~1` on Windows. Vite uses it as well, and compares paths as text.
 *
 * The normal `realpathSync` keeps short names.
 */
export function getRealPath(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
}
