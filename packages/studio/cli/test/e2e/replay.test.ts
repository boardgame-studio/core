import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, edit, openTools, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('the Replay Viewer', () => {
  it('plays a recorded match from a file', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await choose(page.getByLabel('Who plays as player 2'), 'You');
    await startMatch(studio);
    await page.getByRole('tab', { name: 'Commands' }).click();
    for (const cell of [0, 3, 1, 4, 2]) {
      const command = `{"type":"PLACE_MARK","cell":${cell}}`;
      await page.getByRole('button', { name: `Send ${command}` }).click();
      await page.getByRole('status').getByText(command).waitFor();
    }
    await page.getByRole('tab', { name: 'Saves' }).click();
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download this match' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('tic-tac-toe-5.json');
    const file = path.join(createFolder(), 'match.json');
    await download.saveAs(file);

    await page.getByRole('button', { name: 'Leave match' }).click();
    await page.getByLabel('Open a file as a replay').setInputFiles(file);
    const bar = page.getByRole('region', { name: 'Replay' });
    await openTools(page);
    await bar.getByText('Revision 0 of 5').waitFor();
    // The knob starts at the edge of its track.
    const slider = bar.getByRole('slider');
    expect(await slider.evaluate((input) => getComputedStyle(input).padding)).toBe('0px');
    await bar.getByRole('button', { name: 'Next' }).click();
    await bar.getByText('Revision 1 of 5').waitFor();
    await bar.getByRole('button', { name: 'Back' }).click();
    await bar.getByText('Revision 0 of 5').waitFor();
    await choose(bar.getByLabel('Speed'), '4×');
    await bar.getByRole('button', { name: 'Play' }).click();
    await bar.getByRole('button', { name: 'Stop' }).waitFor();
    await bar.getByText('Revision 5 of 5').waitFor();
    // The view can be the winner's own.
    await game
      .locator('.ttt-status')
      .getByText(/^(?:You win!|Player 1 wins\.)$/)
      .waitFor({ state: 'attached' });
    await bar.getByRole('button', { name: 'Play' }).waitFor();
    await page.getByRole('button', { name: 'Show revision 2' }).click();
    await bar.getByText('Revision 2 of 5').waitFor();
    await bar.getByRole('slider').fill('4');
    await bar.getByText('Revision 4 of 5').waitFor();

    // The controls are below the game, whatever the tools do.
    await page.getByRole('button', { name: 'Fold the tools' }).click();
    await bar.getByRole('button', { name: 'Back' }).click();
    await bar.getByText('Revision 3 of 5').waitFor();
    expect(await page.getByRole('button', { name: 'Close replay' }).isVisible()).toBe(true);
    await openTools(page);

    // The drawer opens at its edge too, and marks what the search finds.
    const edge = page.getByRole('separator', { name: 'Edge of the drawer' });
    expect(await bar.getByRole('img').count()).toBe(0);
    await edge.press('Enter');
    const moves = bar.getByRole('img', { name: 'Player 1: 3 moves', exact: true });
    await moves.waitFor();
    // The middle of the knob, which is 16 pixels wide, is on the same line of time as the moves.
    const [track, time] = [await slider.boundingBox(), await moves.boundingBox()];
    expect((track?.x ?? 0) + 8).toBeCloseTo(time?.x ?? 0, 0);
    expect((track?.width ?? 0) - 16).toBeCloseTo(time?.width ?? 0, 0);
    await page.getByRole('searchbox', { name: 'Search the moves' }).fill('"cell":8');
    await bar.getByRole('img', { name: /^Player 1: 3 moves, \d found$/ }).waitFor();
    await page.getByRole('button', { name: 'Clear' }).click();
    await edge.dblclick({ position: { x: 60, y: 5 } });
    await bar.getByRole('img').first().waitFor({ state: 'detached' });
    await page.getByRole('tab', { name: 'State' }).click();
    await page.getByText('changed, was null').waitFor();

    // The recording stays open when the rules change, and shows where they differ.
    expect(await bar.getByRole('alert').count()).toBe(0);
    edit(
      path.join(folder, 'core/src/rules/index.ts'),
      'if (state.board[cell] !== null)',
      'if (cell === 1 || state.board[cell] !== null)',
    );
    await bar
      .getByRole('alert')
      .getByText(/The first difference is at revision 3/)
      .waitFor();
    await bar.getByText('Revision 2 of 2').waitFor();
    await bar.getByText(/CELL_OCCUPIED/).waitFor();
  });

  it('shows the numbers of the game at each move', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    mkdirSync(path.join(folder, 'core/src/metrics'), { recursive: true });
    writeFileSync(
      path.join(folder, 'core/src/metrics/index.ts'),
      `import { defineMetrics } from '@boardgame-studio/sdk';
export default defineMetrics<{ board: (string | null)[] }, unknown>([
  {
    id: 'cells', name: 'Cells', description: 'The cells of a player.',
    perPlayer: true, timeline: true, best: 'highest',
    measure: ({ state }, id) => state.board.filter((owner) => owner === id).length,
  },
  {
    id: 'broken', name: 'Broken', description: 'It never works.',
    measure: () => { throw new Error('Nothing to count.'); },
  },
]);`,
    );
    edit(
      path.join(folder, 'game.json'),
      '"manifestVersion": 3,',
      '"manifestVersion": 3, "metrics": "core/src/metrics/index.ts",',
    );
    writeFileSync(
      path.join(folder, 'analytics.json'),
      '{ "version": 1, "sections": [{ "title": "The board", "show": ["game.cells"] }], "hide": ["choices"] }',
    );
    const studio = await open(await startStudio(folder));
    const { page } = studio;
    await choose(page.getByLabel('Who plays as player 2'), 'You');
    await startMatch(studio);
    // Only a replay has them.
    expect(await page.getByRole('region', { name: 'Replay' }).count()).toBe(0);
    await page.getByRole('tab', { name: 'Commands' }).click();
    for (const cell of [4, 0, 8]) {
      const command = `{"type":"PLACE_MARK","cell":${cell}}`;
      await page.getByRole('button', { name: `Send ${command}` }).click();
      await page.getByRole('status').getByText(command).waitFor();
    }
    await page.getByRole('tab', { name: 'Log' }).click();
    await page.getByRole('button', { name: 'Show move 1' }).click();
    const bar = page.getByRole('region', { name: 'Replay' });
    await bar.getByRole('slider').fill('3');
    await page.getByRole('button', { name: 'Open the timeline' }).click();
    const cells = bar.getByRole('img', { name: /^Cells, from 0 to 2\. At the end: .* 2, .* 1$/ });
    await cells.waitFor();
    // Also in a match with a few moves, the row of a player is not higher than its name needs.
    const row = bar.getByRole('img', { name: 'Player 1: 2 moves', exact: true });
    expect((await row.boundingBox())?.height).toBeLessThan(40);
    await bar.getByText('Ahead').waitFor();
    // The game asks for this one as a timeline, and the designer for the others.
    expect(await bar.getByText(/Nothing to count/).count()).toBe(0);
    await bar.getByRole('button', { name: 'Graphs' }).click();
    const choice = page.getByRole('dialog', { name: 'Graphs' });
    expect(await choice.getByRole('checkbox').count()).toBe(4);
    await choice.getByRole('checkbox', { name: 'Broken' }).check();
    await page.keyboard.press('Escape');
    await bar.getByText(/Nothing to count/).waitFor();
    // A click opens the move at that time.
    await cells.click({ position: { x: 1, y: 5 }, force: true });
    await bar.getByText('Revision 0 of 3').waitFor();
    // The number changes at once, and the rest comes with the picture.
    await bar.getByText('Ahead').waitFor({ state: 'detached' });

    // In the timeline, a click anywhere on a move opens it, but not one on its buttons.
    await page.getByRole('tab', { name: 'Timeline' }).click();
    const moves = page.getByRole('list', { name: 'Timeline' }).locator('> li');
    expect(await moves.first().innerText()).toMatch(/^1\b/);
    await moves.nth(1).click({ position: { x: 200, y: 45 } });
    await bar.getByText('Revision 2 of 3').waitFor();
    await moves.nth(2).getByRole('button', { name: 'Copy move 3 as JSON' }).click();
    // A type gets a color, and so do all moves that have it. The browser keeps it.
    await page.getByRole('button', { name: 'Types: all' }).click();
    const types = page.getByRole('dialog', { name: 'Types' });
    await types.getByRole('button', { name: 'Color of PLACE_MARK' }).click();
    await types.getByRole('button', { name: 'Cyan' }).click();
    await bar
      .getByRole('img', { name: 'Player 1: 2 moves, 2 with a color', exact: true })
      .waitFor();
    await types.getByRole('button', { name: 'Color wheel' }).click();
    await page.getByRole('slider', { name: 'Color', exact: true }).press('ArrowRight');
    await page.keyboard.press('Escape');
    const kept = await page.evaluate(() => localStorage.getItem('bgs:type-colors:tic-tac-toe'));
    expect(JSON.parse(kept ?? 'null')).toEqual({ PLACE_MARK: '#ff5ef2' });
    await types.getByRole('button', { name: 'Remove the color' }).click();
    await bar.getByRole('img', { name: 'Player 1: 2 moves', exact: true }).waitFor();
    // The search can have several types.
    const boxes = types.getByRole('checkbox');
    await boxes.nth(1).check();
    await boxes.nth(2).check();
    await page.getByText('3 of 3 moves').waitFor();
    await boxes.first().check();
    expect(await boxes.nth(1).isChecked()).toBe(false);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Types: all' }).waitFor();
    await bar.getByText('Revision 2 of 3').waitFor();

    // A click on a player in the bar shows the game as they see it.
    const second = page.getByRole('list', { name: 'Players' }).getByRole('button').nth(1);
    expect(await second.getAttribute('aria-pressed')).toBe('false');
    await second.click();
    await page.getByRole('combobox', { name: 'Show as' }).getByText('Player 2').waitFor();
    expect(await second.getAttribute('aria-pressed')).toBe('true');

    // In a narrow window, everything is in the tabs of one panel below the game.
    await page.setViewportSize({ width: 700, height: 844 });
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    await tab('Moves').waitFor();
    expect(await page.getByRole('separator').count()).toBe(1);
    expect(await tab('Timeline').getAttribute('aria-selected')).toBe('true');
    await tab('Moves').click();
    await cells.waitFor();
    expect(await bar.getByRole('slider').count()).toBe(1);
    await page.getByRole('button', { name: 'Fold the tools' }).click();
    await cells.waitFor({ state: 'detached' });
    // The tabs stay, none of them is open, and a click opens one.
    expect(await page.getByRole('tab', { selected: true }).count()).toBe(0);
    await bar.getByRole('button', { name: 'Next' }).click();
    await bar.getByText('Revision 3 of 3').waitFor();
    await tab('Options').click();
    await page.getByRole('combobox', { name: 'Renderer' }).waitFor();
    // A phone has only the controls.
    await page.setViewportSize({ width: 390, height: 844 });
    await tab('Options').waitFor({ state: 'detached' });
    expect(await page.getByRole('tab').count()).toBe(0);
    expect(await page.getByRole('separator').count()).toBe(0);
    await bar.getByRole('button', { name: 'Back' }).click();
    await bar.getByText('Revision 2 of 3').waitFor();
    const tools = page.getByRole('complementary', { name: 'Tools' });
    expect((await tools.boundingBox())?.height).toBeLessThan(110);
    expect(await tools.evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Close replay' }).waitFor();
    // With more room, the options are over the tabs again.
    await page.setViewportSize({ width: 1280, height: 800 });
    await tab('Options').waitFor({ state: 'detached' });
    expect(await tab('Timeline').getAttribute('aria-selected')).toBe('true');
  });

  it('shows the point of view of each player', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await page.getByText(/^Move 4:/).waitFor();
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Passing');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Replay Passing' }).click();
    await openTools(page);
    await page.getByText('Revision 0 of 3').waitFor();
    await choose(page.getByLabel('Show as'), 'Player 3');
    await game.getByText('Choose 3 more cards to pass to Player 4.').waitFor({ state: 'attached' });
  });

  it('explains a file that is not a match', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { page } = await open(await startStudio(folder));
    const file = path.join(folder, 'other.json');
    writeFileSync(file, 'text');
    await page.getByLabel('Open a file as a replay').setInputFiles(file);
    await page.getByText('"other.json" is not a saved match.').waitFor();
    writeFileSync(file, readFileSync(path.join(folder, 'game.json')));
    await page.getByLabel('Open a file as a replay').setInputFiles(file);
    await page.getByRole('alert').getByText('This is not a saved match.').waitFor();
  });
});
