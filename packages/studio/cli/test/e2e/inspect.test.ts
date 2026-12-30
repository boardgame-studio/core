import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** Starts a game for people only, so that nothing happens on its own. */
async function openForPeople(name: string, players: number) {
  const folder = createFolder();
  copyGame(name, folder);
  const studio = await open(await startStudio(folder));
  for (let player = 2; player <= players; player++) {
    await choose(studio.page.getByLabel(`Who plays as player ${player}`), 'You');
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

    await game.locator('[data-cell="4"]').press('Enter');
    await tree.getByText('changed, was null').waitFor();
    await tree.getByLabel('Only changes').check();
    await expect.poll(() => tree.getByRole('listitem').count()).toBe(2);
    await tree.getByLabel('Only changes').uncheck();
    await tree.getByLabel('Search').fill('players');
    await tree.getByRole('button', { name: 'players [2]' }).waitFor();
    await expect.poll(() => tree.getByRole('button', { name: 'board [9]' }).count()).toBe(0);
  });

  it('show exactly what a player can see', async () => {
    const { page, game } = await openForPeople('hearts', 4);
    await page.getByRole('tab', { name: 'Player view' }).click();
    const tree = page.getByRole('region', { name: 'View of the player' });
    const first = await tree.innerText();
    await choose(page.getByRole('tabpanel').getByRole('combobox'), 'Player 3');
    await expect.poll(() => tree.innerText()).not.toBe(first);

    // The picture can stay with a player who is not at turn.
    await choose(page.getByLabel('Show as'), 'Player 3');
    await game.getByText('Choose 3 more cards to pass to Player 4.').waitFor({ state: 'attached' });
  });

  it('send commands as any player, and explain why the rules refuse them', async () => {
    const { page, game } = await openForPeople('tic-tac-toe', 2);
    await page.getByRole('tab', { name: 'Commands' }).click();
    await page.getByRole('button', { name: 'Send {"type":"PLACE_MARK","cell":4}' }).click();
    const answer = page.getByRole('status', { name: 'Answer of the rules' });
    await answer.getByText('The rules accepted it.').waitFor();
    await game.getByText('Your turn. You play O.').waitFor({ state: 'attached' });

    const command = page.getByLabel('Own command as JSON');
    await command.fill('{ "type": ');
    expect(await page.getByRole('button', { name: 'Send', exact: true }).isDisabled()).toBe(true);
    await command.fill('{ "type": "PLACE_MARK", "cell": 4 }');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await answer.getByText('CELL_OCCUPIED').waitFor();
    await answer.getByText('This cell is already taken.').waitFor();
    await choose(page.getByLabel('Send as'), 'Player 1');
    await page.getByText('It is not the turn of this player.').waitFor();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await answer.getByText('NOT_ACTIVE').waitFor();
  });

  it('log the moves in words, and open the replay at a move', async () => {
    const { page } = await openForPeople('tic-tac-toe', 2);
    await page.getByRole('tab', { name: 'Commands' }).click();
    for (const [index, cell] of [4, 0].entries()) {
      const command = `{"type":"PLACE_MARK","cell":${cell}}`;
      await page
        .getByLabel('Send as')
        .getByText(`Player ${index + 1}`)
        .waitFor();
      await page.getByRole('button', { name: `Send ${command}` }).click();
      await page.getByRole('status').getByText(command).waitFor();
    }
    await page.getByRole('tab', { name: 'Log' }).click();
    const log = page.getByRole('list', { name: 'Log of moves' });
    await log.getByText('Player 1: mark placed').waitFor();
    await log.getByText('Player 2: mark placed').waitFor();
    await log.getByRole('button', { name: 'Show move 1' }).click();
    const bar = page.getByRole('region', { name: 'Replay' });
    await bar.getByText('Revision 1 of 2').waitFor();
    // The log stays open in the replay, and marks the move on the screen.
    const current = page.getByRole('list', { name: 'Log of moves' }).locator('[aria-current]');
    expect(await current.innerText()).toContain('Player 1: mark placed');
  });

  it('open the rules of the game in a drawer, with its pictures', async () => {
    const { page } = await openForPeople('three-fronts', 2);
    await page.getByRole('button', { name: 'Player aid' }).click();
    const drawer = page.getByRole('complementary', { name: 'Player aid' });
    const escort = drawer.getByRole('img', { name: 'Escort' });
    await escort.waitFor();
    await expect
      .poll(() => escort.evaluate((image: HTMLImageElement) => image.naturalWidth), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Rules' }).click();
    await page
      .getByRole('complementary', { name: 'Rules' })
      .getByRole('heading', { name: 'Withdrawing' })
      .waitFor();
    await page.getByRole('button', { name: 'Close the guide' }).click();
    expect(await page.getByRole('complementary', { name: 'Rules' }).count()).toBe(0);
  });

  it('list events with the players who can see them', async () => {
    const { page } = await openForPeople('hearts', 4);
    await page.getByRole('tab', { name: 'Commands' }).click();
    // Everybody passes three cards. Only the two players of each pass may see them.
    for (let player = 1; player <= 4; player++) {
      await choose(page.getByLabel('Send as'), `Player ${player}`);
      await page
        .getByRole('button', { name: /^Send \{/ })
        .first()
        .click();
      await page
        .getByRole('status', { name: 'Answer of the rules' })
        .getByText(`Player ${player} sent`)
        .waitFor();
    }
    await page.getByRole('tab', { name: 'Timeline' }).click();
    const timeline = page.getByRole('list', { name: 'Timeline' });
    await timeline
      .getByText('Only for Player 1, Player 2. A part for Player 3, Player 4')
      .waitFor();
    const started = timeline.getByRole('listitem').filter({ hasText: 'PASS_CHOSEN' }).first();
    expect(await started.innerText()).not.toContain('Only for');

    // The fields of an event are words, and a filter leaves only the moves that fit.
    expect(await timeline.innerText()).not.toContain('{"');
    // A player has a name and a color in place of the ID.
    expect(await started.innerText()).not.toMatch(/\bp1\b/);
    const colorOf = (name: string) =>
      timeline
        .getByText(name, { exact: true })
        .first()
        .evaluate((element) => getComputedStyle(element).color);
    expect(await colorOf('Player 1')).not.toBe(await colorOf('Player 2'));
    await choose(page.getByLabel('Player', { exact: true }), 'Player 2');
    await page.getByText('1 of 4 moves').waitFor();
    expect(await timeline.locator('> li').count()).toBe(1);
    await page.getByRole('searchbox', { name: 'Search the moves' }).fill('no such card');
    await page.getByText('Nothing found').waitFor();
    // The log has the same search.
    await page.getByRole('tab', { name: 'Log' }).click();
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect
      .poll(() => page.getByRole('list', { name: 'Log of moves' }).getByRole('listitem').count())
      .toBe(4);
  });
});
