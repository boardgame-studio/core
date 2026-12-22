import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

interface PackageInfo {
  readonly root: string;
  readonly peers: ReadonlySet<string>;
}

/** The package that a bare specifier imports, such as `pixi.js` or `@scope/name`; null for a path. */
export function packageNameOf(specifier: string): string | null {
  if (/^[./\0]/.test(specifier) || /^[a-z][a-z0-9+.-]*:/i.test(specifier)) return null;
  const [first, second] = specifier.split('/');
  if (first === undefined || first === '') return null;
  if (!first.startsWith('@')) return first;
  return second === undefined || second === '' ? null : `${first}/${second}`;
}

/** Whether `file` is `folder` or inside it. */
export function isInside(file: string, folder: string): boolean {
  const relative = path.relative(folder, file);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function realFolder(folder: string): string {
  try {
    return realpathSync(folder);
  } catch {
    return path.resolve(folder);
  }
}

/**
 * Gives a game the one copy of each peer dependency that its own install holds, also for a package
 * that lives outside the game's workspace, such as a core package linked from a local checkout.
 *
 * pnpm resolves a package's peers from the package that depends on it. A linked package has no such
 * install: Node.js would find the copies in its own folder, and the game would hold two of them
 * (`pixi.js` twice, with its extensions registered in only one). Here such an import is resolved as
 * if one of the game's own modules (`anchors`) had made it. Inside the workspace nothing changes.
 */
export function gamePeers(workspaceRoot: string, anchors: () => readonly string[]): Plugin {
  const root = realFolder(workspaceRoot);
  const packages = new Map<string, PackageInfo | null>();

  const packageOf = (file: string): PackageInfo | null => {
    const visited: string[] = [];
    let folder = path.dirname(file);
    let found: PackageInfo | null = null;
    for (;;) {
      const known = packages.get(folder);
      if (known !== undefined) {
        found = known;
        break;
      }
      visited.push(folder);
      const manifest = path.join(folder, 'package.json');
      if (existsSync(manifest)) {
        const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as {
          name?: unknown;
          peerDependencies?: Record<string, unknown>;
        };
        if (typeof parsed.name === 'string') {
          found = { root: folder, peers: new Set(Object.keys(parsed.peerDependencies ?? {})) };
          break;
        }
      }
      const parent = path.dirname(folder);
      if (parent === folder) break;
      folder = parent;
    }
    for (const seen of visited) packages.set(seen, found);
    return found;
  };

  return {
    name: 'bgs:game-peers',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (importer === undefined || !path.isAbsolute(importer)) return null;
      const name = packageNameOf(source);
      if (name === null) return null;
      const owner = packageOf(importer.replace(/[?#].*$/, ''));
      if (owner === null || !owner.peers.has(name) || isInside(owner.root, root)) return null;
      for (const anchor of anchors()) {
        const resolved = await this.resolve(source, anchor, { ...options, skipSelf: true });
        if (resolved !== null) return resolved;
      }
      return null;
    },
  };
}
