import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';
import { PLATFORM_VERSION } from '../src/index.js';

const repository = path.resolve(import.meta.dirname, '../../../..');

/** Creates a folder outside the repository. It disappears after the test. */
export function createFolder(): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'bgs-')));
  onTestFinished(() => {
    // A server that has just stopped can still write a file there, which makes one try fail with
    // ENOTEMPTY, so it tries again.
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  return folder;
}

/**
 * Copies a test game from `fixtures/games`: frozen copies of reference games, which live in the
 * games repository. Its dependencies can be in a folder above, as in a monorepo.
 */
export function copyGame(
  name: string,
  folder: string,
  { modules = folder }: { readonly modules?: string } = {},
): void {
  const source = path.join(repository, 'fixtures/games', name);
  const parts = ['game.json', 'package.json', 'src', 'assets', 'docs', 'core', 'client'];
  for (const part of parts) {
    const from = path.join(source, part);
    if (existsSync(from)) {
      cpSync(from, path.join(folder, part), {
        recursive: true,
        // The configurations of TypeScript point into the games workspace.
        filter: (file) => !/[\\/](?:node_modules|dist|tsconfig\.json)$/.test(file),
      });
    }
  }
  const scope = path.join(modules, 'node_modules/@boardgame-studio');
  mkdirSync(scope, { recursive: true });
  const linked: [name: string, folder: string][] = [
    ['sdk', 'sdk'],
    ['renderer-protocol', 'renderer/protocol'],
    ['renderer-kit-dom', 'renderer/kit-dom'],
    ['renderer-kit-pixi', 'renderer/kit-pixi'],
    ['renderer-kit-terminal', 'renderer/kit-terminal'],
    ['plugin-playing-cards', '../plugins/playing-cards'],
    ['plugin-sound', '../plugins/sound'],
    ['plugin-board-graph', '../plugins/board-graph'],
    ['plugin-ismcts', '../plugins/ismcts'],
  ];
  for (const [name, folder] of linked) {
    const link = path.join(scope, name);
    if (!existsSync(link)) symlinkSync(path.join(repository, 'packages', folder), link, 'junction');
  }
  // A Pixi renderer imports Pixi itself, as the kit does.
  const pixi = path.join(modules, 'node_modules/pixi.js');
  if (!existsSync(pixi)) {
    const installed = realpathSync(
      path.join(repository, 'packages/renderer/kit-pixi/node_modules/pixi.js'),
    );
    symlinkSync(installed, pixi, 'junction');
  }
  // A game imports its own packages by name, such as its core.
  for (const part of ['core', ...listFolders(path.join(folder, 'client'), 'client/')]) {
    const file = path.join(folder, part, 'package.json');
    if (!existsSync(file)) continue;
    const { name } = JSON.parse(readFileSync(file, 'utf8')) as { readonly name: string };
    const link = path.join(modules, 'node_modules', name);
    if (!existsSync(link)) symlinkSync(path.join(folder, part), link, 'junction');
  }
}

const listFolders = (folder: string, prefix: string) =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? [prefix + entry.name] : [],
      )
    : [];

/**
 * Creates a plugin that is not published, in its own folder, and links it into a game, like
 * `pnpm add ../my-cards`. Returns its folder.
 *
 * It has its own copy of the SDK, which stops the page when something loads it.
 */
export function linkPlugin(
  game: string,
  packageName: string,
  files: Readonly<Record<string, string | object>>,
): string {
  const folder = createFolder();
  const all = {
    'package.json': {
      name: packageName,
      version: '1.2.0',
      type: 'module',
      exports: { './core': './src/core.js' },
    },
    'plugin.json': {
      manifestVersion: 1,
      id: packageName,
      name: 'My plugin',
      description: 'A plugin for a test.',
      platform: `^${PLATFORM_VERSION}`,
      levels: ['core'],
    },
    'node_modules/@boardgame-studio/sdk/package.json': { type: 'module', main: 'index.js' },
    'node_modules/@boardgame-studio/sdk/index.js':
      "throw new Error('This is a second copy of the SDK.');",
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    const file = path.join(folder, name);
    mkdirSync(path.dirname(file), { recursive: true });
    if (typeof content === 'string') writeFileSync(file, content);
    else writeJson(file, content);
  }
  const link = path.join(game, 'node_modules', packageName);
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(folder, link, 'junction');
  return folder;
}

/**
 * Creates a package in its own folder, and links it into a game, like `pnpm add ../my-renderer`.
 * Returns its folder.
 */
export function linkPackage(
  game: string,
  packageName: string,
  files: Readonly<Record<string, string | object>>,
): string {
  const folder = createFolder();
  const all = { 'package.json': { name: packageName, version: '1.0.0', type: 'module' }, ...files };
  for (const [name, content] of Object.entries(all)) {
    const file = path.join(folder, name);
    mkdirSync(path.dirname(file), { recursive: true });
    if (typeof content === 'string') writeFileSync(file, content);
    else writeJson(file, content);
  }
  const link = path.join(game, 'node_modules', packageName);
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(folder, link, 'junction');
  return folder;
}

/** Changes one JSON file of a game. */
export function changeJson(file: string, changes: object): void {
  const content = JSON.parse(readFileSync(file, 'utf8')) as object;
  writeJson(file, { ...content, ...changes });
}

export function writeJson(file: string, content: unknown): void {
  writeFileSync(file, JSON.stringify(content, null, 2));
}
