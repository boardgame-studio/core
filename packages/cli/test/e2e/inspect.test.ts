import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** Starts a game for people only, so that nothing happens on its own. */
async function openForPeople(name: string, players: number) {
  const folder = createFolder();
  copyGame(name, folder);
  const studio = await open(await startStudio(folder));
  for (let player = 2; player <= players; player++) {
    await studio.page.getByLabel(`Who plays as player ${player}`).selectOption('Person');
  }
  await startMatch(studio);
  await studio.page.getByText(/^Move 1:/).waitFor();
  return studio;
}

describe('the inspectors', () => {
  it('show the state, and mark what the last move has changed', async () => {
    const { page, game } = await openForPeople('tic-tac-toe', 2);
    await page.getByRole('tab', { name: 'State' }).click();
    const tree = page.getByRole('region', { name: 'Complete state' });
    await tree.getByRole('button', { name: 'board [9]' }).waitFor();
    expect(await tree.getByText('changed').count()).toBe(0);

    await game.locator('[data-node="cell-4"]').press('Enter');
    await tree.getByText('changed, was null').waitFor();
    await tree.getByLabel('Only changes').check();
    expect(await tree.getByRole('listitem').count()).toBe(2);
    await tree.getByLabel('Only changes').uncheck();
    await tree.getByLabel('Search').fill('players');
    await tree.getByRole('button', { name: 'players [2]' }).waitFor();
    expect(await tree.getByRole('button', { name: 'board [9]' }).count()).toBe(0);
  });

  it('show exactly what a player can see', async () => {
    const { page, game } = await openForPeople('hearts', 4);
    await page.getByRole('tab', { name: 'Player view' }).click();
    const tree = page.getByRole('region', { name: 'View of the player' });
    const first = await tree.innerText();
    await page.getByRole('tabpanel').getByRole('combobox').selectOption('Player 3');
    await expect.poll(() => tree.innerText()).not.toBe(first);

    // The picture can stay with a player who is not at turn.
    await page.getByLabel('Show as').selectOption('Player 3');
    await game.getByText('Choose three cards for Player 4').waitFor({ state: 'attached' });
  });
});
