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
import { Problem, PLATFORM_VERSION } from '@boardgame-studio/studio-project';

const TEMPLATES = fileURLToPath(new URL('../../template', import.meta.url));
const GAME_TEMPLATE = path.join(TEMPLATES, 'game');
const CLIENT_TEMPLATES = path.join(TEMPLATES, 'client');
/** What the Studio shows for a client from a template, by its folder. */
const CLIENT_NAMES: Readonly<Record<string, string>> = { dom: 'HTML', pixi: 'Pixi' };

export interface CreateOptions {
  /** The default comes from the name of the folder. */
  readonly name?: string | undefined;
  /** Also starts a git repository, unless the folder is already in one. */
  readonly git?: boolean;
  /** Also adds a client from a template, such as `pixi`. */
  readonly client?: string | undefined;
}

/**
 * Creates a game folder from the template: `game.json`, the core, and an HTML client in
 * `client/dom`. With `client`, it also adds that client. For a folder that is already a game, it
 * only adds the client. Returns a text with the next steps.
 */
export function createGame(
  folder: string,
  { name, git = false, client }: CreateOptions = {},
): string {
  const target = path.resolve(folder);
  if (client !== undefined) requireClientTemplate(client);
  if (client !== undefined && existsSync(path.join(target, 'game.json'))) {
    return addClient(target, client);
  }
  const id = createId(path.basename(target));
  const title = name?.trim() ?? createTitle(id);
  if (title === '') throw new Problem('The name of the game is empty.');
  if (existsSync(target) && readdirSync(target).some((file) => file !== '.git')) {
    throw new Problem(`${target} is not empty. Choose a new folder.`);
  }
  // Checked first, so that a missing git leaves no half finished game.
  if (git) requireGit();

  mkdirSync(target, { recursive: true });
  cpSync(GAME_TEMPLATE, target, { recursive: true });
  renameSync(path.join(target, 'gitignore'), path.join(target, '.gitignore'));
  const file = (name: string) => path.join(target, name);
  for (const name of ['package.json', 'core/package.json', 'client/dom/package.json']) {
    replace(file(name), '"^0.0.0"', `"^${PLATFORM_VERSION}"`);
  }
  replace(file('core/package.json'), '"name": "my-game"', `"name": "${id}"`);
  renameClient(target, 'dom', id);
  replace(file('game.json'), '"name": "Pig"', `"name": ${JSON.stringify(title)}`);
  replace(file('game.json'), '"id": "pig"', `"id": "${id}"`);
  replace(file('game.json'), '"^0.0.0"', `"^${PLATFORM_VERSION}"`);
  replace(file('core/src/rules/index.ts'), "id: 'pig'", `id: '${id}'`);
  replace(file('README.md'), '# My game', `# ${title}`);

  const notes: string[] = [];
  if (client !== undefined) notes.push(addClientFiles(target, client, id));
  if (git) {
    if (isInRepository(target)) notes.push('The folder is already in a git repository.');
    else runGit(target, 'init', '--quiet');
  }
  const workspace = findWorkspace(path.dirname(target));
  if (workspace !== null) {
    notes.push(
      `${workspace} is a pnpm workspace. Remove pnpm-workspace.yaml from the new game, and add its folders core and client/* to the workspace.`,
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

/** The clients that `bgs create --client` can add. */
export function listClientTemplates(): string[] {
  return readdirSync(CLIENT_TEMPLATES).sort();
}

function requireClientTemplate(client: string): void {
  const known = listClientTemplates();
  if (!known.includes(client)) {
    throw new Problem(`There is no client "${client}" to add. Choose one of: ${known.join(', ')}.`);
  }
}

/** Adds a client from a template to a game that exists. */
function addClient(target: string, client: string): string {
  const { name: id } = JSON.parse(readFileSync(path.join(target, 'core/package.json'), 'utf8')) as {
    readonly name?: unknown;
  };
  if (typeof id !== 'string') {
    throw new Problem(
      `${target} has no core/package.json with a name, as a game from bgs create has.`,
    );
  }
  const note = addClientFiles(target, client, id);
  const place = path.relative(process.cwd(), target) || '.';
  return [note, '', 'Next steps:', `  cd ${quote(place)}`, '  pnpm install', '  pnpm dev'].join(
    '\n',
  );
}

/** Copies the template of a client into `client/<name>`, and lists it in `game.json` if needed. */
function addClientFiles(target: string, client: string, id: string): string {
  const folder = path.join(target, 'client', client);
  if (existsSync(folder)) throw new Problem(`${folder} exists already.`);
  const manifestFile = path.join(target, 'game.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as {
    manifestVersion?: number;
    clients?: { name: string; kind: string; module?: string }[];
  };
  const name = CLIENT_NAMES[client] ?? client;
  const clients = manifest.clients ?? [];
  if (clients.some((entry) => entry.name === name)) {
    throw new Problem(`game.json already has a client "${name}".`);
  }
  cpSync(path.join(CLIENT_TEMPLATES, client), folder, { recursive: true });
  replace(path.join(folder, 'package.json'), '"^0.0.0"', `"^${PLATFORM_VERSION}"`);
  renameClient(target, client, id);
  // The Studio finds a client in its standard place, unless the game lists its clients itself.
  if (manifest.manifestVersion === 4 && manifest.clients === undefined) {
    return `Added the client "${name}" in client/${client}.`;
  }
  manifest.clients = [
    ...clients,
    { name, kind: 'browser', module: `client/${client}/src/index.ts` },
  ];
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  return `Added the client "${name}" in client/${client}, and listed it in game.json.`;
}

/** Gives a client of the template the name of the game, in its package and its imports. */
function renameClient(target: string, client: string, id: string): void {
  const folder = path.join(target, 'client', client);
  const packageFile = path.join(folder, 'package.json');
  replace(packageFile, `"name": "my-game-${client}"`, `"name": "${id}-${client}"`);
  replace(packageFile, '"my-game": "workspace:*"', `"${id}": "workspace:*"`);
  for (const file of listFiles(folder)) {
    if (!file.endsWith('.ts')) continue;
    const content = readFileSync(file, 'utf8');
    if (content.includes("'my-game/rules'")) {
      writeFileSync(
        file,
        content.replaceAll("'my-game/rules'", () => `'${id}/rules'`),
      );
    }
  }
}

function listFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const place = path.join(folder, entry.name);
    return entry.isDirectory() ? listFiles(place) : [place];
  });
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
