import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import { copyGame, createFolder } from '../game-folder.js';

const main = path.resolve(import.meta.dirname, '../../dist/main.js');
let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
});
afterAll(async () => {
  await browser.close();
});

/** Runs `bgs dev` as a developer would, and returns the address that it prints. */
async function start(folder: string): Promise<{ url: string; child: ChildProcess }> {
  const child = spawn(process.execPath, [main, 'dev', '--no-open'], { cwd: folder });
  onTestFinished(() => {
    child.kill();
  });
  let output = '';
  const url = await new Promise<string>((resolve, reject) => {
    const read = (data: Buffer) => {
      output += data.toString();
      const found = /http:\/\/localhost:\d+\//.exec(output);
      if (found) resolve(found[0]);
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => {
      reject(new Error(output));
    });
  });
  return { url, child };
}

async function open(url: string): Promise<Page> {
  const page = await browser.newPage();
  onTestFinished(() => page.close());
  await page.goto(url);
  return page;
}

function edit(file: string, from: string, to: string): void {
  const content = readFileSync(file, 'utf8');
  if (!content.includes(from)) throw new Error(`${file} does not contain "${from}".`);
  writeFileSync(file, content.replace(from, to));
}

describe('bgs dev', () => {
  it('runs a game from a plain folder, and reloads it after each change', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const { url } = await start(folder);
    const page = await open(url);
    await page.getByText(/^Choose three cards/).waitFor({ state: 'attached' });
    expect(await page.title()).toBe('Hearts');

    edit(path.join(folder, 'src/presentation/index.ts'), 'Choose three cards', 'Pick three cards');
    await page.getByText(/^Pick three cards/).waitFor({ state: 'attached' });

    edit(path.join(folder, 'src/rules/index.ts'), 'const PASS_SIZE = 3', 'const PASS_SIZE = 2');
    await page
      .getByText('Pass 0 of 2')
      .or(page.getByRole('button', { name: /of 2/ }))
      .first()
      .waitFor({ state: 'attached' });

    const asset = page.waitForRequest(/card-back\.svg/);
    edit(path.join(folder, 'assets/card-back.svg'), '<svg', '<!-- new --><svg');
    await asset;

    // A mistake is shown, and the server continues.
    const manifest = path.join(folder, 'game.json');
    edit(manifest, '"name": "Hearts"', '"name": ""');
    await page
      .locator('vite-error-overlay')
      .getByText(/has problems/)
      .first()
      .waitFor();
    edit(manifest, '"name": ""', '"name": "My hearts"');
    await page.waitForFunction(() => document.title === 'My hearts');
  });

  it('runs one of several games in a repository', async () => {
    const repository = createFolder();
    const folder = path.join(repository, 'games/oware');
    mkdirSync(folder, { recursive: true });
    copyGame('oware', folder, { modules: repository });
    const { url } = await start(folder);
    const page = await open(url);
    await page.getByText('Your turn, Player 1').waitFor({ state: 'attached' });
  });

  it('runs a game without a picture', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    edit(path.join(folder, 'game.json'), '"presentation": "src/presentation/index.ts",', '');
    const { url } = await start(folder);
    const page = await open(url);
    await page.getByRole('button', { name: 'PLACE_MARK cell 4' }).waitFor({ state: 'attached' });
  });

  it('is not reachable for other computers and websites', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { url } = await start(folder);
    // Another website can give its own name the address of this computer.
    const { stdout } = await promisify(execFile)('curl', [
      ...['-s', '-o', '-', '-w', '%{http_code}'],
      ...['-H', 'Host: evil.example', `${url}src/rules/index.ts`],
    ]);
    expect(stdout).toMatch(/403$/);
  });

  it('explains a problem, and fails', async () => {
    const folder = createFolder();
    const failure = promisify(execFile)(process.execPath, [main, 'dev'], { cwd: folder });
    await expect(failure).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/is not a game folder/) as string,
    });
  });
});
