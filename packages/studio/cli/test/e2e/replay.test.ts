import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, edit, startMatch, startStudio, useBrowser } from './studio.js';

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
    await bar.getByText('Revision 0 of 5').waitFor();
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

    // Collapsed, the replay keeps its controls.
    const edge = page.getByRole('separator', { name: 'Edge of the tools' });
    await edge.dblclick();
    await bar.getByRole('slider').waitFor({ state: 'detached' });
    await bar.getByRole('button', { name: 'Back' }).click();
    await bar.getByTitle('Revision 3 of 5').waitFor();
    await bar.getByRole('button', { name: 'Speed: 4×' }).click();
    await bar.getByRole('button', { name: 'Speed: 0.5×' }).waitFor();
    await bar.getByRole('button', { name: 'Play' }).click();
    await bar.getByRole('button', { name: 'Stop' }).click();
    expect(await page.getByRole('button', { name: 'Close replay' }).isVisible()).toBe(true);
    await edge.dblclick();
    await bar.getByRole('slider').waitFor();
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
