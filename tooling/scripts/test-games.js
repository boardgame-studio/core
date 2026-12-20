/**
 * Installs and checks the example games in `games/`, a workspace of its own.
 *
 * The games use the platform as a game outside this repository does: as packed packages. The script
 * builds the platform, packs it into `games/.platform/`, installs the games from there, and runs
 * their type check, lint and tests. With `--install`, it only installs them, for example before
 * `pnpm studio`.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SCOPE = '@boardgame-studio';
const root = path.resolve(import.meta.dirname, '../..');
const games = path.join(root, 'games');
const platform = path.join(games, '.platform');
const installOnly = process.argv.includes('--install');

function run(command, args, cwd, env = {}) {
  console.log(`> ${command} ${args.join(' ')}`);
  // On Windows, pnpm is a script and not a program.
  const shell = process.platform === 'win32' && command === 'pnpm';
  execFileSync(command, args, { cwd, stdio: 'inherit', shell, env: { ...process.env, ...env } });
}

/** The packages that the overrides of the games lead to their packed files. */
const names = [
  ...readFileSync(path.join(games, 'pnpm-workspace.yaml'), 'utf8').matchAll(
    /'@boardgame-studio\/([a-z-]+)': 'file:\.\/\.platform\/\1\.tgz'/g,
  ),
].map(([, name]) => name);
if (names.length === 0) throw new Error('games/pnpm-workspace.yaml has no packed packages.');

run('pnpm', ['build'], root);
const packed = mkdtempSync(path.join(tmpdir(), 'platform-'));
try {
  const filters = names.map((name) => `--filter=${SCOPE}/${name}`);
  run('pnpm', [...filters, 'pack', '--pack-destination', packed], root);
  rmSync(platform, { recursive: true, force: true });
  mkdirSync(platform);
  for (const name of names) {
    const file = readdirSync(packed).find((entry) =>
      new RegExp(`^boardgame-studio-${name}-\\d.*\\.tgz$`).test(entry),
    );
    if (!file) throw new Error(`The package "${name}" was not packed.`);
    // A name without the version, so that the overrides in pnpm-workspace.yaml stay the same.
    renameSync(path.join(packed, file), path.join(platform, `${name}.tgz`));
  }
} finally {
  rmSync(packed, { recursive: true, force: true });
}

// The packed files keep their names and versions, so pnpm would keep the old install of them.
// Without the lock file and the installed packages, it reads them again. The rest comes from its store.
rmSync(path.join(games, 'pnpm-lock.yaml'), { force: true });
rmSync(path.join(games, 'node_modules'), { recursive: true, force: true });
run('pnpm', ['install', '--no-frozen-lockfile'], games);
// The games must use the packed packages, never the source of the platform.
for (const name of ['sdk', 'core-testkit', 'renderer-protocol']) {
  const installed = realpathSync(path.join(games, 'hearts/client/dom/node_modules', SCOPE, name));
  if (!installed.startsWith(path.join(games, 'node_modules'))) {
    throw new Error(`"${name}" is linked from ${installed}.`);
  }
}

if (!installOnly) {
  run('pnpm', ['typecheck'], games);
  // The rules of the games must be deterministic, as the rules of the platform are.
  // Lint reads every TypeScript project with types, so it needs the heap size of `pnpm lint`.
  run('pnpm', ['exec', 'eslint', 'games'], root, {
    LINT_GAMES: '1',
    NODE_OPTIONS: '--max-old-space-size=6144',
  });
  run('pnpm', ['test'], games);
  // Each game builds a bundle, which loads and plays a match without Vite (ADR 13).
  for (const game of readdirSync(games, { withFileTypes: true })) {
    if (game.isDirectory() && existsSync(path.join(games, game.name, 'game.json'))) {
      run('pnpm', ['exec', 'bgs', 'build', game.name], games);
    }
  }
  console.log('The games work with the packed platform.');
}
