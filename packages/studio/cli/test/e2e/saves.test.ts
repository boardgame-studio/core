import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { playAgain } from '../../src/simulate/play-again.js';
import { ReportStore } from '../../src/simulate/reports.js';
import { simulateGame } from '../../src/simulate/simulate-game.js';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import {
  choose,
  edit,
  readOptions,
  showMoreSettings,
  startMatch,
  startStudio,
  useBrowser,
  openTools,
} from './studio.js';

const open = useBrowser();

describe('saves and undo', () => {
  it('return to an earlier position', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const url = await startStudio(folder);
    const studio = await open(url);
    const { page, game } = studio;
    await showMoreSettings(page);
    await page.getByLabel('Name of player 1').fill('Ana');
    await choose(page.getByLabel('Who plays as player 2'), 'You');
    await startMatch(studio);
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByText('Move 2: Player 2').waitFor();

    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('../Center');
    expect(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled()).toBe(true);
    await page.getByLabel('Name', { exact: true }).fill('Center taken');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Saved "Center taken" at revision 1.').waitFor();
    const file = path.join(folder, '.bgs/0.0.0/saves/Center taken.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ revision: 1 });

    // An undo goes back one command, and all tools show it.
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('tab', { name: 'Timeline' }).click();
    await page.getByText('Undo, back to revision 0').waitFor();
    await page.getByText('undone').waitFor();
    await page.getByRole('tab', { name: 'State' }).click();
    await page.getByText('changed, was "player-1"').waitFor();
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    expect(await page.getByRole('button', { name: 'Undo' }).isDisabled()).toBe(true);

    // The save is there also after a restart of the Studio, and knows the names.
    await page.reload();
    await page.getByRole('button', { name: 'Continue Center taken' }).press('Enter');
    await openTools(page);
    await page.getByText('Move 2: Player 2').waitFor();
    await page.getByRole('button', { name: 'About this match' }).click();
    await page.getByRole('dialog').getByText('Ana', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await game.getByText('Your turn. You play O.').waitFor({ state: 'attached' });

    // Another version of the rules cannot continue it, and the running match stays.
    edit(path.join(folder, 'core/src/rules/index.ts'), 'version: 1', 'version: 2');
    await page.getByText('version 2').waitFor({ state: 'attached' });
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Load Center taken' }).press('Enter');
    await page
      .getByRole('alert')
      .getByText(/needs version 1 of the game/)
      .waitFor();
    await page.getByText('Move 2: Player 2').waitFor();

    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Delete Center taken' }).click();
    await page.getByRole('button', { name: 'Delete it' }).click();
    await page.getByText('There are no saved matches.').waitFor();
  });

  it('can be watched, also only those of one build', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    // Files that two versions of the game have left.
    for (const [version, name, revision] of [
      ['0.9.0', 'Old', 0],
      ['0.10.0', 'New', 0],
    ] as const) {
      const place = path.join(folder, '.bgs', version, 'saves');
      mkdirSync(place, { recursive: true });
      writeFileSync(path.join(place, `${name}.json`), JSON.stringify({ players: [], revision }));
    }
    const { page } = await open(await startStudio(folder));
    const replays = page.getByRole('region', { name: 'Replays' });
    const watch = replays.getByRole('button', { name: /^Watch / });
    await watch.first().waitFor();
    expect(await watch.count()).toBe(2);
    const select = replays.getByLabel('Filter by build');
    expect(await readOptions(select)).toEqual(['All builds', '0.10.0', '0.9.0']);
    await choose(select, '0.9.0');
    expect(await watch.evaluateAll((all) => all.map(({ ariaLabel }) => ariaLabel))).toEqual([
      'Watch Old',
    ]);
    // Only what the list shows is selected.
    await choose(select, 'All builds');
    await replays.getByRole('checkbox', { name: 'Select all' }).check();
    await choose(select, '0.9.0');
    await replays.getByText('1 selected').waitFor();
    await choose(select, 'All builds');
    await replays.getByRole('button', { name: 'Delete 2 matches' }).click();
    await page.getByRole('button', { name: 'Delete them' }).click();
    await replays.getByText('None yet.').waitFor();
    expect(readdirSync(path.join(folder, '.bgs/0.9.0/saves'))).toEqual([]);
  });

  it('open to show the numbers of the match', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    // The simulation makes the build, which measures the match.
    const { report } = await simulateGame(folder, { matches: 1, workers: 1, name: 'first' });
    const at = { version: '0.0.0', name: 'first', index: 0 };
    const match = await playAgain(new ReportStore(folder), folder, at);
    mkdirSync(path.join(folder, '.bgs/0.0.0/playtests'));
    writeFileSync(path.join(folder, '.bgs/0.0.0/playtests/one.json'), JSON.stringify(match));

    const { page } = await open(await startStudio(folder));
    const replays = page.getByRole('region', { name: 'Replays' });
    // The other one asks before it deletes the match.
    const row = replays.getByRole('button', { expanded: false }).first();
    await row.click();
    const count = report.matches[0]?.commands ?? 0;
    await replays.getByText(`${count} turns`, { exact: true }).waitFor();
    const moves = replays.getByRole('row', { name: /^Moves/ }).getByRole('cell');
    expect((await moves.allTextContents()).map(Number).reduce((a, b) => a + b, 0)).toBe(count);
    await replays.getByRole('button', { expanded: true }).click();
    expect(await replays.getByRole('table').isVisible()).toBe(false);
  });

  it('are possible with the tools hidden, as far as a match needs them', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await page.getByText('Against yourself').click();
    await startMatch(studio);
    const tools = page.getByRole('complementary', { name: 'Tools' });
    const edge = page.getByRole('separator', { name: 'Edge of the tools' });
    const widthOf = async () => (await tools.boundingBox())?.width ?? 0;
    /** Drags the edge to the left, or to the right with a negative number. Below it is the game. */
    const drag = async (way: number) => {
      const box = await edge.boundingBox();
      if (!box) throw new Error('There is no edge.');
      const [x, y] = [box.x + box.width / 2, box.y + 300];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - way / 2, y, { steps: 5 });
      await page.mouse.move(x - way, y, { steps: 5 });
      await page.mouse.up();
    };
    const before = await widthOf();
    await drag(100);
    expect(await widthOf()).toBeCloseTo(before + 100, -1);
    // The tab in the middle can be dragged too, which does not fold the tools.
    const tab = await page.getByRole('button', { name: 'Fold the tools' }).boundingBox();
    const middle = { x: (tab?.x ?? 0) + 5, y: (tab?.y ?? 0) + 20 };
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x + 50, middle.y, { steps: 5 });
    await page.mouse.up();
    expect(await widthOf()).toBeCloseTo(before + 50, -1);
    await drag(-before);
    await page.getByRole('tab').first().waitFor({ state: 'detached' });
    await drag(before);
    await page.getByRole('tab', { name: 'Log' }).waitFor();
    await edge.dblclick({ position: { x: 5, y: 60 } });
    await page.getByRole('tab').first().waitFor({ state: 'detached' });
    const buttons = page.getByRole('toolbar', { name: 'Match' }).getByRole('button');
    const names = ['Undo', 'Pause', 'Restart', 'Leave match', 'Screen: Whole window'];
    for (const [index, name] of names.entries()) {
      expect(await buttons.nth(index).getAttribute('aria-label')).toBe(name);
    }
    expect(await buttons.count()).toBe(names.length);
    expect(await buttons.allInnerTexts()).toEqual(names.map(() => ''));
    expect(await page.getByRole('tab').count()).toBe(0);
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByRole('button', { name: 'Undo' }).click();
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });

    // Each match starts with the icons.
    await page.reload();
    await page.getByRole('button', { name: 'Start the playtest' }).press('Enter');
    await buttons.first().waitFor();
    expect(await page.getByRole('tab').count()).toBe(0);
    await edge.press('Enter');
    await page.getByRole('tab', { name: 'Log' }).waitFor();
    expect(await page.getByRole('button', { name: 'Undo' }).innerText()).toBe('Undo');
  });

  it('have the tools below the game in a narrow window, also with an edge to drag', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page } = studio;
    await page.setViewportSize({ width: 640, height: 800 });
    await startMatch(studio);
    const tools = page.getByRole('complementary', { name: 'Tools' });
    const edge = page.getByRole('separator', { name: 'Edge of the tools' });
    await tools.waitFor();
    const drag = async (to: number) => {
      const box = await edge.boundingBox();
      if (!box) throw new Error('There is no edge.');
      await page.mouse.move(400, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(400, to, { steps: 5 });
      await page.mouse.up();
    };
    await drag(400);
    expect((await tools.boundingBox())?.height).toBeCloseTo(400, -1);
    await drag(780);
    // Then only their tabs are left, over the whole width.
    await page.getByRole('tabpanel').waitFor({ state: 'detached' });
    expect((await tools.boundingBox())?.width).toBe(640);
    expect((await tools.boundingBox())?.height).toBeLessThan(60);
    await edge.dblclick({ position: { x: 5, y: 5 } });
    expect((await tools.boundingBox())?.height).toBeCloseTo(400, -1);
  });

  it('leave only the commands of the match on a phone', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { page } = await open(await startStudio(folder));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Start the playtest' }).press('Enter');
    const tools = page.getByRole('complementary', { name: 'Tools' });
    const commands = tools.getByRole('button');
    await tools.getByRole('button', { name: 'Leave match' }).waitFor();
    expect(await commands.evaluateAll((all) => all.map((one) => one.ariaLabel))).toEqual([
      'Undo',
      'Pause',
      'Restart',
      'Leave match',
    ]);
    expect((await tools.boundingBox())?.height).toBeLessThan(60);
    // Sideways, they are beside the game. Only a touch screen is a phone there.
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await session.send('Emulation.setEmitTouchEventsForMouse', {
      enabled: true,
      configuration: 'mobile',
    });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await tools.boundingBox())?.width).toBeLessThan(60);
    expect(await page.getByRole('tab').count()).toBe(0);
    expect(await commands.count()).toBe(4);
  });

  it('let computer players wait', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByText('Move 3: Player 1').waitFor();
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByText('Move 4: Player 2').waitFor();
    const pause = page.getByRole('button', { name: 'Pause', pressed: true });
    await pause.waitFor();
    await page.waitForTimeout(1000);
    await page.getByText('Move 4: Player 2').waitFor();
    await pause.click();
    await page.getByText('Move 5: Player 1').waitFor();
  });
  it('keep each playtest as it goes on', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await page.getByText('Against yourself').click();
    await startMatch(studio);
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByText('Move 2: Player 2').waitFor();
    // The last move is kept also when the designer leaves at once.
    await page.getByRole('button', { name: 'Leave match' }).click();
    const list = page.getByRole('region', { name: 'Unfinished matches' });
    await list.getByText('In progress').waitFor();
    await list.getByText(/^Version 0\.0\.0, Player 1, Player 2, 1 move$/).waitFor();

    await page.reload();
    await list.getByRole('button', { name: /^Continue/ }).click();
    await page.getByRole('button', { name: 'Pause', pressed: true }).click();
    for (const [index, cell] of [0, 1, 2, 7].entries()) {
      const turn = `Your turn. You play ${index % 2 === 0 ? 'O' : 'X'}.`;
      await game.getByText(turn).waitFor({ state: 'attached' });
      await game.locator(`[data-cell="${cell}"]`).press('Enter');
    }
    await page.getByRole('dialog').getByText('Player 1 wins').waitFor();
    await page.getByRole('button', { name: 'Leave match' }).click();
    // A match with an end is only among the replays.
    const replays = page.getByRole('region', { name: 'Replays' });
    await replays.getByText('Finished').waitFor();
    await replays.getByText(/5 moves\. Won by Player 1$/).waitFor();
    await list.waitFor({ state: 'detached' });
    // It went on in the same file.
    const kept = readdirSync(path.join(folder, '.bgs/0.0.0/playtests'));
    expect(kept).toEqual([expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.json$/)]);

    await replays.getByRole('button', { name: /^Watch/ }).click();
    await page.getByRole('region', { name: 'Replay', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close replay' }).click();
    await replays.getByRole('button', { name: /^Delete/ }).click();
    await page.getByRole('button', { name: 'Delete it' }).click();
    await replays.getByText(/^None yet/).waitFor();
  });

  it('go on after a replay, from the same move', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await page.getByText('Against yourself').click();
    await startMatch(studio);
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByText('Move 2: Player 2').waitFor();
    await page.getByRole('tab', { name: 'Log' }).click();
    await page.getByRole('button', { name: 'Show move 1' }).click();
    await page.getByRole('region', { name: 'Replay', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close replay' }).click();

    await page.getByRole('button', { name: 'Leave match' }).waitFor();
    await page.getByText('Move 2: Player 2').waitFor();
    await game.locator('[data-cell="0"]').press('Enter');
    await page.getByText('Move 3: Player 1').waitFor();
    // It is still the same playtest. Leaving it ends it for good.
    await page.getByRole('button', { name: 'Leave match' }).click();
    await page.getByRole('button', { name: 'Start the playtest' }).waitFor();
    // The last write can still be going on, in a file that ends with .tmp.
    const kept = readdirSync(path.join(folder, '.bgs/0.0.0/playtests'));
    expect(kept.filter((name) => name.endsWith('.json'))).toHaveLength(1);
  });
});
