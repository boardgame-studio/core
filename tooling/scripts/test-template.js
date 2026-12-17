/**
 * Proves that a game can live outside this repository.
 *
 * It packs the SDK, copies the template to a temporary folder, installs the packed file there, and
 * runs the template's own checks.
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const SDK = '@boardgame-studio/game-sdk';
const root = path.resolve(import.meta.dirname, '../..');
const workDir = realpathSync(mkdtempSync(path.join(tmpdir(), 'game-template-')));
const project = path.join(workDir, 'my-game');

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

try {
  run('pnpm', ['build'], root);
  run('pnpm', ['--filter', SDK, 'pack', '--pack-destination', workDir], root);
  const tarball = readdirSync(workDir).find((name) => name.endsWith('.tgz'));
  if (!tarball) throw new Error('The SDK was not packed.');

  cpSync(path.join(root, 'templates/game'), project, {
    recursive: true,
    filter: (source) => path.basename(source) !== 'node_modules',
  });
  const packageFile = path.join(project, 'package.json');
  const manifest = JSON.parse(readFileSync(packageFile, 'utf8'));
  manifest.dependencies[SDK] = `file:../${tarball}`;
  writeFileSync(packageFile, JSON.stringify(manifest, null, 2));

  run('pnpm', ['install', '--no-frozen-lockfile'], project);
  const installed = realpathSync(path.join(project, 'node_modules', SDK));
  if (!installed.startsWith(project)) throw new Error(`The SDK is linked from ${installed}.`);

  run('pnpm', ['typecheck'], project);
  run('pnpm', ['test'], project);
  const load =
    "const { default: game } = await import('./src/rules/index.ts'); console.log(game.id);";
  run('node', ['--input-type=module', '--eval', load], project);
  console.log('The template works outside the repository.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
