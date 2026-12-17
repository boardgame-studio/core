import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { onTestFinished } from 'vitest';

const repository = path.resolve(import.meta.dirname, '../../..');

/** Creates a folder outside the repository. It disappears after the test. */
export function createFolder(): string {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'bgs-')));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return folder;
}

/** Copies a reference game. Its dependencies can be in a folder above, as in a monorepo. */
export function copyGame(
  name: string,
  folder: string,
  { modules = folder }: { readonly modules?: string } = {},
): void {
  const source = path.join(repository, 'packages/game-examples', name);
  for (const part of ['game.json', 'package.json', 'src', 'assets']) {
    const from = path.join(source, part);
    if (existsSync(from)) cpSync(from, path.join(folder, part), { recursive: true });
  }
  const scope = path.join(modules, 'node_modules/@boardgame-studio');
  mkdirSync(scope, { recursive: true });
  for (const item of ['game-sdk', 'presentation-contract', 'presentation-sdk']) {
    const link = path.join(scope, item);
    if (!existsSync(link)) symlinkSync(path.join(repository, 'packages', item), link, 'junction');
  }
}

export function writeJson(file: string, content: unknown): void {
  writeFileSync(file, JSON.stringify(content, null, 2));
}
