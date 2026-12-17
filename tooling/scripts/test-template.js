/**
 * Proves that a game can live outside this repository.
 *
 * It packs the platform packages, installs the packed CLI in a temporary folder, creates a game with
 * it, runs the game's own checks with the packed packages, and uses the game in the Studio.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { playInStudio } from './play-in-studio.js';

const SCOPE = '@boardgame-studio';
/** The packages that the template uses, together with the packages that they need. */
const packages = [
  'game-sdk',
  'state-engine',
  'runtime-headless',
  'presentation-contract',
  'presentation-sdk',
  'testkit',
  'studio-protocol',
  'cli',
];
const root = path.resolve(import.meta.dirname, '../..');
// The native version also replaces short names on Windows, such as RUNNER~1. Vite needs that.
const workDir = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'game-template-')));
const project = path.join(workDir, 'my-game');

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`);
  // On Windows, pnpm is a script and not a program.
  const shell = process.platform === 'win32' && command === 'pnpm';
  execFileSync(command, args, { cwd, stdio: 'inherit', shell });
}

try {
  run('pnpm', ['build'], root);
  const filters = packages.map((name) => `--filter=${SCOPE}/${name}`);
  run('pnpm', [...filters, 'pack', '--pack-destination', workDir], root);
  const tarballs = readdirSync(workDir).filter((name) => name.endsWith('.tgz'));

  // The packages are not on npm, so every request for one of them must lead to its packed file.
  const overrides = packages.map((name) => {
    const tarball = tarballs.find((file) => file.startsWith(`boardgame-studio-${name}-`));
    if (!tarball) throw new Error(`The package "${name}" was not packed.`);
    return `  '${SCOPE}/${name}': 'file:../${tarball}'`;
  });
  const install = (folder) => {
    const content = `overrides:\n${overrides.join('\n')}\n`;
    writeFileSync(path.join(folder, 'pnpm-workspace.yaml'), content);
    run('pnpm', ['install', '--no-frozen-lockfile'], folder);
  };

  const tools = path.join(workDir, 'tools');
  mkdirSync(tools);
  const packageManager = 'pnpm@11.0.9';
  const dependencies = { [`${SCOPE}/cli`]: '^0.0.0' };
  writeFileSync(
    path.join(tools, 'package.json'),
    JSON.stringify({ private: true, packageManager, dependencies }),
  );
  install(tools);
  run('pnpm', ['exec', 'bgs', 'create', project], tools);
  install(project);
  for (const name of ['game-sdk', 'testkit', 'cli']) {
    const installed = realpathSync(path.join(project, 'node_modules', SCOPE, name));
    if (!installed.startsWith(project)) throw new Error(`"${name}" is linked from ${installed}.`);
  }

  run('pnpm', ['typecheck'], project);
  run('pnpm', ['test'], project);
  const load =
    "const { default: game } = await import('./src/rules/index.ts'); console.log(game.id);";
  run('node', ['--input-type=module', '--eval', load], project);
  await playInStudio(project);
  console.log('The template works outside the repository.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
