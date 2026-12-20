import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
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
    await game.getByText('Your turn.').waitFor({ state: 'attached' });

    await page.getByRole('link', { name: 'All games' }).click();
    await page.getByRole('button', { name: `Remove ${others} from the list` }).click();
    await page.getByRole('button', { name: 'Open Hearts' }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Open Oware' }).waitFor();
  });

  it('keeps one port, and a stable address for each game', async () => {
    const [home, folder] = [createFolder(), createFolder()];
    for (const name of ['oware', 'tic-tac-toe']) {
      mkdirSync(path.join(folder, name));
      copyGame(name, path.join(folder, name), { modules: folder });
    }
    const url = await startStudio(folder, { home });
    const studio = await open(url);
    const { page, game } = studio;
    const { origin } = new URL(url);

    await page.getByRole('button', { name: 'Open Oware' }).click();
    await page.getByRole('heading', { name: 'Oware' }).waitFor();
    expect(page.url()).toBe(`${origin}/games/oware`);
    const frame = page.locator('iframe');
    expect(await frame.getAttribute('src')).toBe(
      `http://oware.localhost:${new URL(url).port}/bgs/game`,
    );
    await startMatch(studio);
    await game.getByText('Your turn.').waitFor({ state: 'attached' });

    // The game cannot use the API, also not for another game.
    const answer = await page
      .frames()
      .find((child) => child.url().includes('oware.localhost'))
      ?.evaluate(async (address) => {
        try {
          return (await fetch(address)).status;
        } catch {
          return 'refused';
        }
      }, `${origin}/api/games/tic-tac-toe/project`);
    expect(answer).toBe('refused');

    // A second tab with another game, on the same port.
    const other = await open(`${origin}/games/tic-tac-toe`);
    await other.page.getByRole('heading', { name: 'Tic-tac-toe' }).waitFor();
    await startMatch(other);
    await other.page.getByText('Move 1: Player 1').waitFor();

    await page.reload();
    await page.getByRole('heading', { name: 'Oware' }).waitFor();
    await page.goBack();
    await page.getByRole('heading', { name: 'Games' }).waitFor();

    const missing = await open(`${origin}/games/no-such-game`);
    await missing.page.getByRole('alert').getByText('There is no game "no-such-game"').waitFor();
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
