import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { createTaughtGame } from '../add-tutorial.js';
import { main, startStudio, useBrowser, type StudioPage, openTools } from './studio.js';

const open = useBrowser();

const learn = ({ page }: StudioPage) =>
  page.getByRole('button', { name: 'Learn to play' }).press('Enter');

describe('the tutorial of a game', () => {
  it('shows each lesson above the game, and survives a save and an undo', async () => {
    const studio = await open(await startStudio(createTaughtGame().folder));
    const { page, game } = studio;
    const lesson = page.getByRole('region', { name: 'Tutorial' });
    await learn(studio);
    await lesson.getByRole('heading', { name: 'A corner' }).waitFor();
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    // Only the move of the lesson works.
    await game.locator('[data-cell="8"]').press('Enter');
    await game.locator('[data-cell="0"]').press('Enter');
    await lesson.getByText('Step 2 of 3').waitFor();
    // The bot played what the tutorial asked for.
    await openTools(page);
    await page.getByText('Move 3: Player 1').waitFor();
    await game.locator('[data-cell="3"]').getByText('O').waitFor({ state: 'attached' });
    expect(await game.locator('[data-cell="8"]').getByText('X').count()).toBe(0);

    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Lesson 2');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Saved "Lesson 2" at revision 2.').waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Continue Lesson 2' }).press('Enter');
    await lesson.getByText('Step 2 of 3').waitFor();

    // Computer players wait after a load.
    await page.getByRole('button', { name: 'Pause', pressed: true }).click();
    await game.locator('[data-cell="1"]').press('Enter');
    await lesson.getByText('Step 3 of 3').waitFor();
    await openTools(page);
    await page.getByText('Move 5: Player 1').waitFor();
    await game.locator('[data-cell="2"]').press('Enter');
    const end = page.getByRole('dialog', { name: 'You can play now' });
    await end.getByText('Three in a row win.').waitFor();
    await end.getByRole('button', { name: 'Watch the replay' }).press('Enter');
    await page.getByRole('region', { name: 'Replay' }).waitFor();
    await lesson.waitFor();
  });

  it('is a part of the bundle', { timeout: 60_000 }, async () => {
    const { folder } = createTaughtGame();
    const output = execFileSync(process.execPath, [main, 'build'], {
      cwd: folder,
      encoding: 'utf8',
    });
    expect(output).toContain('Playing the tutorial…\nPlayed a match of 5 moves to its end.');
    const studio = await open(await startStudio(path.join(folder, '.bgs/0.0.0/build')));
    await learn(studio);
    await studio.page.getByRole('heading', { name: 'A corner' }).waitFor();
  });

  it('has no button in a game without one', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { page } = await open(await startStudio(folder));
    await page.getByRole('button', { name: 'Start the playtest' }).waitFor();
    expect(await page.getByRole('button', { name: 'Learn to play' }).count()).toBe(0);
  });
});
