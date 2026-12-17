import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('one Studio for all games', () => {
  it('opens games from different places', async () => {
    const [home, oware, others] = [createFolder(), createFolder(), createFolder()];
    copyGame('oware', oware);
    for (const name of ['hearts', 'tic-tac-toe']) {
      mkdirSync(path.join(others, name));
      copyGame(name, path.join(others, name), { modules: others });
    }

    const studio = await open(await startStudio(home, { command: 'studio', home }));
    const { page, game } = studio;
    await page.getByText('There are no games yet.').waitFor();
    const add = async (folder: string) => {
      await page.getByLabel('Add a game').fill(folder);
      await page.getByRole('button', { name: 'Add' }).click();
    };
    await add(path.join(home, 'nothing'));
    await page.getByRole('alert').getByText('does not exist').waitFor();
    await add(oware);
    await page.getByRole('button', { name: 'Open Oware' }).waitFor();
    expect(await page.getByRole('alert').count()).toBe(0);
    await add(others);

    await page.getByRole('button', { name: 'Open Tic-tac-toe' }).click();
    await page.getByRole('heading', { name: 'Tic-tac-toe' }).waitFor();
    await startMatch(studio);
    await page.getByText('Move 1: Player 1').waitFor();

    await page.getByRole('link', { name: 'All games' }).click();
    await page.getByRole('button', { name: 'Open Oware' }).click();
    await startMatch(studio);
    await game.getByText('Your turn, Player 1').waitFor({ state: 'attached' });

    await page.getByRole('link', { name: 'All games' }).click();
    await page.getByRole('button', { name: `Remove ${others} from the list` }).click();
    await page.getByRole('button', { name: 'Open Hearts' }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Open Oware' }).waitFor();
  });

  it('remembers a game that was opened directly', async () => {
    const [home, folder] = [createFolder(), createFolder()];
    copyGame('oware', folder);
    const { page } = await open(await startStudio(folder, { home }));
    await page.getByRole('heading', { name: 'Oware' }).waitFor();
    await page.goto(await startStudio(home, { command: 'studio', home }));
    await page.getByRole('button', { name: 'Open Oware' }).waitFor();
  });
});
