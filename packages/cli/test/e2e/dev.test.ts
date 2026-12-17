import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../game-folder.js';
import { edit, main, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('bgs dev', () => {
  it('runs a game from a plain folder, and reloads it after each change', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText(/^Choose three cards/).waitFor({ state: 'attached' });
    expect(await page.title()).toBe('Hearts - Boardgame Studio');

    edit(path.join(folder, 'src/presentation/index.ts'), 'Choose three cards', 'Pick three cards');
    await game.getByText(/^Pick three cards/).waitFor({ state: 'attached' });

    edit(path.join(folder, 'src/rules/index.ts'), 'const PASS_SIZE = 3', 'const PASS_SIZE = 2');
    await game
      .getByText('Pass 0 of 2')
      .or(game.getByRole('button', { name: /of 2/ }))
      .first()
      .waitFor({ state: 'attached' });

    // A mistake is shown, and the server continues.
    const manifest = path.join(folder, 'game.json');
    edit(manifest, '"name": "Hearts"', '"name": ""');
    await page
      .getByRole('alert')
      .getByText(/has problems/)
      .waitFor();
    edit(manifest, '"name": ""', '"name": "My hearts"');
    await page.getByRole('heading', { name: 'My hearts' }).waitFor();
    // Only this message. The computer players still pass three cards, so the new rules refuse that.
    await page.getByText(/has problems/).waitFor({ state: 'detached' });
  });

  it('loads an asset again after a change', async () => {
    const folder = createFolder();
    copyGame('ne-ljuti-se-covece', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText('A six brings a piece into the game').waitFor({ state: 'attached' });
    const asset = page.waitForRequest(/die-1\.svg/);
    edit(path.join(folder, 'assets/die-1.svg'), '<svg', '<!-- new --><svg');
    await asset;
  });

  it('runs one of several games in a repository', async () => {
    const repository = createFolder();
    const folder = path.join(repository, 'games/oware');
    mkdirSync(folder, { recursive: true });
    copyGame('oware', folder, { modules: repository });
    const studio = await open(await startStudio(folder));
    const { game } = studio;
    await startMatch(studio);
    await game.getByText('Your turn, Player 1').waitFor({ state: 'attached' });
  });

  it('runs a game without a picture', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    edit(path.join(folder, 'game.json'), '"presentation": "src/presentation/index.ts",', '');
    const studio = await open(await startStudio(folder));
    const { game } = studio;
    await startMatch(studio);
    await game.getByRole('button', { name: 'PLACE_MARK cell 4' }).waitFor({ state: 'attached' });
  });

  it('is not reachable for other computers and websites', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const url = await startStudio(folder);
    // Another website can give its own name the address of this computer.
    const { stdout } = await promisify(execFile)('curl', [
      ...['-s', '-o', '-', '-w', '%{http_code}'],
      ...['-H', 'Host: evil.example', `${new URL(url).origin}/src/rules/index.ts`],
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
