import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, startMatch, startStudio, useBrowser, type StudioPage } from './studio.js';

const open = useBrowser();

/** Player 1 wins Tic-Tac-Toe in the top row. */
async function playToTheEnd(studio: StudioPage): Promise<void> {
  const { page, game } = studio;
  await choose(page.getByLabel('Who plays as player 2'), 'You');
  await startMatch(studio);
  for (const [move, cell] of [0, 3, 1, 4, 2].entries()) {
    const player = (move % 2) + 1;
    // Player 1 plays X, and player 2 plays O.
    const mark = player === 1 ? 'X' : 'O';
    await game.getByText(`Your turn. You play ${mark}.`).waitFor({ state: 'attached' });
    await game.locator(`[data-cell="${cell}"]`).press('Enter');
    if (move < 4) await page.getByText(new RegExp(`^Move ${move + 2}:`)).waitFor();
  }
}

describe('the end of a match', () => {
  it('names the winner, and leads to a new match or the replay', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await playToTheEnd(studio);

    const end = page.getByRole('dialog', { name: 'Player 1 wins' });
    await end.waitFor();
    // The dialog lies over the frame of the game. As with the start form (see `startMatch`), Chrome
    // can give a click to the frame while it has not painted the dialog, but a key reaches the button.
    expect(await end.getByText('Match over after 5 moves').count()).toBe(1);
    expect(await end.getByRole('row', { name: /Player 1.*Winner/ }).count()).toBe(1);
    await game
      .locator('.ttt-player.is-winner')
      .getByText(/^X Player 1/)
      .waitFor({ state: 'attached' });

    await end.getByRole('button', { name: 'Show the board' }).press('Enter');
    await end.waitFor({ state: 'detached' });
    await page.getByRole('tab', { name: 'Timeline' }).waitFor();

    await page.getByRole('button', { name: 'Leave match' }).click();
    await playToTheEnd(studio);
    await end.getByRole('button', { name: 'Watch the replay' }).press('Enter');
    await page.getByRole('region', { name: 'Replay' }).waitFor();
    await end.waitFor({ state: 'detached' });

    await page.getByRole('button', { name: 'Close replay' }).click();
    await playToTheEnd(studio);
    await end.getByRole('button', { name: 'New match' }).press('Enter');
    await page.getByRole('button', { name: 'Start the playtest' }).waitFor();
  });
});
