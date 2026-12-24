import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The globs when a folder has no pnpm-workspace.yaml, as in the tests of the tools. */
const DEFAULT_GLOBS = ['apps/*', 'packages/*', 'packages/*/*', 'plugins/*'];

/** Reads the `packages` globs of pnpm-workspace.yaml. Only the simple list form is supported. */
function readGlobs(root) {
  const file = path.join(root, 'pnpm-workspace.yaml');
  if (!existsSync(file)) return DEFAULT_GLOBS;
  const globs = [];
  let isList = false;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (/^\S/.test(line)) isList = /^packages:\s*$/.test(line);
    const item = isList ? /^\s+-\s+['"]?([^'"#\s]+)/.exec(line) : null;
    if (item?.[1]) globs.push(item[1]);
  }
  return globs;
}

/**
 * Lists the packages of the workspace in `root`: the name from `package.json`, and the folder
 * relative to `root`, with `/`. A folder with `src` but without `package.json` gets the name
 * that its folder gives, so that a new package is found before it has one.
 */
export function listPackages(root) {
  const folders = readGlobs(root).flatMap((glob) =>
    globSync(glob, { cwd: root, exclude: (name) => /(^|[\\/])node_modules$/.test(name) }),
  );
  return [...new Set(folders)]
    .map((folder) => folder.split(path.sep).join('/'))
    .flatMap((folder) => {
      const file = path.join(root, folder, 'package.json');
      if (existsSync(file)) {
        const { name, exports } = JSON.parse(readFileSync(file, 'utf8'));
        return name ? [{ name, folder, exports: exports ?? null }] : [];
      }
      if (!existsSync(path.join(root, folder, 'src'))) return [];
      // docs/decisions/projects.md: packages/<group>/<name> is <group>-<name>.
      const short = folder.startsWith('packages/')
        ? folder.slice('packages/'.length).replaceAll('/', '-')
        : path.posix.basename(folder);
      return [{ name: `@boardgame-studio/${short}`, folder, exports: null }];
    })
    .sort((a, b) => a.folder.localeCompare(b.folder));
}

/** The name without the scope `@boardgame-studio/`. Other names stay as they are. */
export const shortName = (name) => name.replace(/^@boardgame-studio\//, '');

/** The folder of a package of the workspace in `root`, by its name with or without the scope. */
export function folderOf(root, name) {
  const full = name.startsWith('@') ? name : `@boardgame-studio/${name}`;
  const found = listPackages(root).find((entry) => entry.name === full);
  if (!found) throw new Error(`The workspace has no package ${full}.`);
  return found.folder;
}
