import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { edit, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('saves and undo', () => {
  it('return to an earlier position', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const url = await startStudio(folder);
    const studio = await open(url);
    const { page, game } = studio;
    await page.getByLabel('Name of player 1').fill('Ana');
    await page.getByLabel('Who plays as player 2').selectOption('Person');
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
    const file = path.join(folder, '.bgs/saves/Center taken.json');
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
    await page.getByRole('button', { name: 'Load Center taken' }).press('Enter');
    await page.getByText('Move 2: Player 2').waitFor();
    await page.getByRole('rowheader', { name: 'Ana' }).waitFor();
    await game.getByText('Your turn. You play O.').waitFor({ state: 'attached' });

    // Another version of the rules cannot continue it, and the running match stays.
    edit(path.join(folder, 'core/src/rules/index.ts'), 'version: 1', 'version: 2');
    await page.getByText('version 2').waitFor();
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Load Center taken' }).press('Enter');
    await page
      .getByRole('alert')
      .getByText(/needs version 1 of the game/)
      .waitFor();
    await page.getByRole('tab', { name: 'Match' }).click();
    await page.getByText('Move 2: Player 2').waitFor();

    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Delete Center taken' }).click();
    await page.getByRole('button', { name: 'Really delete Center taken' }).click();
    await page.getByText('There are no saved matches.').waitFor();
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
});
