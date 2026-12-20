/**
 * Proves that a game can live outside this repository.
 *
 * It packs the platform packages and a plugin, installs the packed CLI in a temporary folder, creates
 * a game with it, adds a Pixi client and the plugin to the game, runs the game's own checks with the
 * packed packages, and plays the game in the Studio with both clients.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { playInStudio } from './play-in-studio.js';

const SCOPE = '@boardgame-studio';
/** The game uses the packed file of this plugin, so the plugin does not have to be published. */
const PLUGIN = 'plugin-playing-cards';
/** The packages that the template uses, together with the packages that they need. */
const packages = [
  'sdk',
  'core-engine',
  'runtime-headless',
  // The core testkit and the plugin still need these two, until the scene toolkit goes (MAL-263).
  'scene-contract',
  'scene-sdk',
  'renderer-protocol',
  'renderer-kit-dom',
  'renderer-kit-pixi',
  'renderer-testkit',
  'core-testkit',
  'studio-protocol',
  'studio-cli',
  PLUGIN,
];
const root = path.resolve(import.meta.dirname, '../..');
// The native version also replaces short names on Windows, such as RUNNER~1. Vite needs that.
const workDir = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'game-template-')));
const project = path.join(workDir, 'my-game');
/** The package with the rules. `game.json` lies in the project. */
const core = path.join(project, 'core');

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`);
  // On Windows, pnpm is a script and not a program.
  const shell = process.platform === 'win32' && command === 'pnpm';
  execFileSync(command, args, { cwd, stdio: 'inherit', shell });
}

/** Lets the rules of the new game load the plugin. */
function usePlugin(folder) {
  const edit = (name, change) => {
    const file = path.join(folder, name);
    const before = readFileSync(file, 'utf8');
    const after = change(before);
    if (after === before) throw new Error(`Nothing changed in ${name}.`);
    writeFileSync(file, after);
  };
  const editJson = (name, change) =>
    edit(name, (text) => JSON.stringify(change(JSON.parse(text)), null, 2));
  editJson('core/package.json', ({ dependencies, ...rest }) => ({
    ...rest,
    // The plugin also has parts for pictures, so it needs the contract as a peer.
    dependencies: {
      ...dependencies,
      [`${SCOPE}/${PLUGIN}`]: '^0.0.0',
      [`${SCOPE}/scene-contract`]: '^0.0.0',
    },
  }));
  editJson('game.json', (manifest) => ({ ...manifest, plugins: [`${SCOPE}/${PLUGIN}`] }));
  edit(
    'core/src/rules/index.ts',
    (code) =>
      `import { createPlayingCards } from '${SCOPE}/${PLUGIN}/core';\n${code}\nif (createPlayingCards().length !== 52) throw new Error('The plugin does not work.');\n`,
  );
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
    // An absolute path, because the game has packages at different depths.
    return `  '${SCOPE}/${name}': 'file:${path.join(workDir, tarball)}'`;
  });
  const install = (folder) => {
    // The game is a workspace of its own, with a core and its clients.
    const file = path.join(folder, 'pnpm-workspace.yaml');
    const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeFileSync(file, `${before}overrides:\n${overrides.join('\n')}\n`);
    run('pnpm', ['install', '--no-frozen-lockfile'], folder);
  };

  const tools = path.join(workDir, 'tools');
  mkdirSync(tools);
  const packageManager = 'pnpm@11.0.9';
  const dependencies = { [`${SCOPE}/studio-cli`]: '^0.0.0' };
  writeFileSync(
    path.join(tools, 'package.json'),
    JSON.stringify({ private: true, packageManager, dependencies }),
  );
  install(tools);
  run('pnpm', ['exec', 'bgs', 'create', project], tools);
  run('pnpm', ['exec', 'bgs', 'create', project, '--client', 'pixi'], tools);
  usePlugin(project);
  install(project);
  for (const [folder, names] of [
    [core, ['sdk', 'core-testkit', PLUGIN]],
    [
      path.join(project, 'client/dom'),
      ['renderer-protocol', 'renderer-kit-dom', 'renderer-testkit'],
    ],
    [path.join(project, 'client/pixi'), ['renderer-kit-pixi']],
    [project, ['studio-cli']],
  ]) {
    for (const name of names) {
      const installed = realpathSync(path.join(folder, 'node_modules', SCOPE, name));
      if (!installed.startsWith(project)) throw new Error(`"${name}" is linked from ${installed}.`);
    }
  }

  run('pnpm', ['typecheck'], project);
  run('pnpm', ['test'], project);
  const load =
    "const { default: game } = await import('./src/rules/index.ts'); console.log(game.id);";
  run('node', ['--input-type=module', '--eval', load], core);
  await playInStudio(project);
  console.log('The template works outside the repository.');
} finally {
  if (process.env.KEEP_TEMPLATE) console.log(`Kept ${workDir}`);
  else rmSync(workDir, { recursive: true, force: true });
}
