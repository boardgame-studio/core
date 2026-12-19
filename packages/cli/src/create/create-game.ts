import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Problem } from '../problem.js';
import { PLATFORM_VERSION } from '../project/platform-version.js';

const TEMPLATE = fileURLToPath(new URL('../../template', import.meta.url));

export interface CreateOptions {
  /** The default comes from the name of the folder. */
  readonly name?: string | undefined;
  /** Also starts a git repository, unless the folder is already in one. */
  readonly git?: boolean;
}

/** Creates a game folder from the template. Returns a text with the next steps. */
export function createGame(folder: string, { name, git = false }: CreateOptions = {}): string {
  const target = path.resolve(folder);
  const id = createId(path.basename(target));
  const title = name?.trim() ?? createTitle(id);
  if (title === '') throw new Problem('The name of the game is empty.');
  if (existsSync(target) && readdirSync(target).some((file) => file !== '.git')) {
    throw new Problem(`${target} is not empty. Choose a new folder.`);
  }
  // Checked first, so that a missing git leaves no half finished game.
  if (git) requireGit();

  mkdirSync(target, { recursive: true });
  cpSync(TEMPLATE, target, { recursive: true });
  renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));
  const file = (name: string) => path.join(target, name);
  // The core has the rules, and the renderer needs only its types.
  for (const name of ['package.json', 'core/package.json', 'renderer/package.json']) {
    replace(file(name), '"^0.0.0"', `"^${PLATFORM_VERSION}"`);
  }
  replace(file('core/package.json'), '"name": "my-game"', `"name": "${id}"`);
  replace(file('renderer/package.json'), '"name": "my-game-renderer"', `"name": "${id}-renderer"`);
  replace(file('package.json'), '"my-game-renderer"', `"${id}-renderer"`);
  replace(file('package.json'), '"my-game"', `"${id}"`);
  replace(file('renderer/package.json'), '"my-game"', `"${id}"`);
  replace(file('core/game.json'), '"my-game-renderer"', `"${id}-renderer"`);
  replace(file('core/game.json'), '"name": "Pig"', `"name": ${JSON.stringify(title)}`);
  replace(file('core/game.json'), '"^0.0.0"', `"^${PLATFORM_VERSION}"`);
  replace(file('core/src/rules/index.ts'), "id: 'pig'", `id: '${id}'`);
  replace(file('renderer/src/adapter.ts'), "'my-game/rules'", `'${id}/rules'`);
  replace(file('renderer/test/presentation.test.ts'), "'my-game/rules'", `'${id}/rules'`);
  replace(file('README.md'), '# My game', `# ${title}`);

  const notes: string[] = [];
  if (git) {
    if (isInRepository(target)) notes.push('The folder is already in a git repository.');
    else runGit(target, 'init', '--quiet');
  }
  const workspace = findWorkspace(path.dirname(target));
  if (workspace !== null) {
    notes.push(
      `${workspace} is a pnpm workspace. Remove pnpm-workspace.yaml from the new game, and add its folders core and renderer to the workspace.`,
    );
  }
  const place = path.relative(process.cwd(), target) || '.';
  return [
    `Created "${title}" in ${target}`,
    ...notes,
    '',
    'Next steps:',
    `  cd ${quote(place)}`,
    '  pnpm install',
    '  pnpm dev',
  ].join('\n');
}

/** Turns the name of a folder into an ID that the SDK accepts. */
function createId(folderName: string): string {
  const id = folderName
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{Mark}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[-\d]+|-+$/g, '');
  if (id === '') {
    throw new Problem(
      `"${folderName}" needs at least one letter from a to z, for the ID of the game.`,
    );
  }
  return id;
}

function createTitle(id: string): string {
  const words = id.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function replace(file: string, from: string, to: string): void {
  const content = readFileSync(file, 'utf8');
  if (!content.includes(from)) throw new Error(`The template has no ${from} in ${file}.`);
  // A function, because "$" has a meaning in a text.
  writeFileSync(
    file,
    content.replaceAll(from, () => to),
  );
}

function findWorkspace(folder: string): string | null {
  if (existsSync(path.join(folder, 'pnpm-workspace.yaml'))) return folder;
  const parent = path.dirname(folder);
  return parent === folder ? null : findWorkspace(parent);
}

function requireGit(): void {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
  } catch {
    throw new Problem('git is not installed. Install it, or leave out --git.');
  }
}

function isInRepository(folder: string): boolean {
  try {
    runGit(folder, 'rev-parse', '--git-dir');
    return true;
  } catch {
    return false;
  }
}

function runGit(folder: string, ...args: readonly string[]): void {
  execFileSync('git', ['-C', folder, ...args], { stdio: 'ignore' });
}

function quote(text: string): string {
  return /\s/.test(text) ? `"${text}"` : text;
}
