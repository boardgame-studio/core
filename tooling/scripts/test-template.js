/**
 * Proves that a game can live outside this repository.
 *
 * It packs the platform packages, copies the template to a temporary folder, installs the packed
 * files there, and runs the template's own checks.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SCOPE = '@boardgame-studio';
/** The packages that the template uses, together with the packages that they need. */
const packages = [
  'game-sdk',
  'state-engine',
  'runtime-headless',
  'presentation-contract',
  'presentation-sdk',
  'testkit',
];
const root = path.resolve(import.meta.dirname, '../..');
const workDir = realpathSync(mkdtempSync(path.join(tmpdir(), 'game-template-')));
const project = path.join(workDir, 'my-game');

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

try {
  run('pnpm', ['build'], root);
  const filters = packages.map((name) => `--filter=${SCOPE}/${name}`);
  run('pnpm', [...filters, 'pack', '--pack-destination', workDir], root);
  const tarballs = readdirSync(workDir).filter((name) => name.endsWith('.tgz'));

  cpSync(path.join(root, 'templates/game'), project, {
    recursive: true,
    filter: (source) => path.basename(source) !== 'node_modules',
  });
  // The packages are not on npm, so every request for one of them must lead to its packed file.
  const overrides = packages.map((name) => {
    const tarball = tarballs.find((file) => file.startsWith(`boardgame-studio-${name}-`));
    if (!tarball) throw new Error(`The package "${name}" was not packed.`);
    return `  '${SCOPE}/${name}': 'file:../${tarball}'`;
  });
  writeFileSync(path.join(project, 'pnpm-workspace.yaml'), `overrides:\n${overrides.join('\n')}\n`);

  run('pnpm', ['install', '--no-frozen-lockfile'], project);
  for (const name of ['game-sdk', 'testkit']) {
    const installed = realpathSync(path.join(project, 'node_modules', SCOPE, name));
    if (!installed.startsWith(project)) throw new Error(`"${name}" is linked from ${installed}.`);
  }

  run('pnpm', ['typecheck'], project);
  run('pnpm', ['test'], project);
  const load =
    "const { default: game } = await import('./src/rules/index.ts'); console.log(game.id);";
  run('node', ['--input-type=module', '--eval', load], project);
  console.log('The template works outside the repository.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
