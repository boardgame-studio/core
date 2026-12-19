import semver from 'semver';
import { readVersion } from './find-package.js';

/** The version of this package. All platform packages have the same version. */
export const PLATFORM_VERSION = readVersion(new URL('../../package.json', import.meta.url));

export function supportsPlatform(range: string): boolean {
  return semver.satisfies(PLATFORM_VERSION, range, { includePrerelease: true });
}
