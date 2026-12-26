import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** Tic-tac-toe with a computer player that never answers, and has no time limit of its own. */
function createGame(): string {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  writeFileSync(
    path.join(folder, 'core/src/bots.ts'),
    'export const stuck = { chooseCommand: () => new Promise(() => undefined) };\n',
  );
  const manifestFile = path.join(folder, 'game.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>;
  writeFileSync(manifestFile, JSON.stringify({ ...manifest, bots: 'core/src/bots.ts' }));
  return folder;
}

describe('the settings page', () => {
  it('stores a key that the page never shows, and gives computer players the chosen time', async () => {
    const home = createFolder();
    const url = await startStudio(createGame(), { home });
    const studio = await open(url);
    const { page, game } = studio;
    await page.getByRole('link', { name: 'All games' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();

    const uploads = page.getByRole('form', { name: 'Uploads' });
    await uploads.getByLabel('Upload key').fill('wrong');
    await uploads.getByRole('button', { name: 'Store key' }).click();
    await page
      .getByRole('alert')
      .getByText(/not an upload key/)
      .waitFor();
    // What the platform offers to copy.
    await uploads.getByLabel('Upload key').fill('BGS_UPLOAD_KEY=bgs_upload_e2e');
    await uploads.getByRole('button', { name: 'Store key' }).click();
    await uploads.getByText(/A key is stored in/).waitFor();
    expect(readFileSync(path.join(home, '.env'), 'utf8')).toContain('=bgs_upload_e2e\n');
    await uploads.getByText('Key stored, not encrypted').waitFor();
    await uploads.getByRole('button', { name: 'Replace key' }).waitFor();

    const anthropic = page.getByRole('form', { name: 'Anthropic' });
    const key = anthropic.getByLabel('API key');
    await key.fill('sk-ant-test-e2e');
    await anthropic.getByRole('button', { name: 'Store key' }).click();
    // It stands in the form with the button.
    await anthropic.getByRole('status').getByText('The key is stored.').waitFor();
    await anthropic.getByText(/A key is stored in/).waitFor();
    expect(await key.inputValue()).toBe('');
    expect(await page.content()).not.toContain('sk-ant-test-e2e');
    expect(readFileSync(path.join(home, '.env'), 'utf8')).toContain('sk-ant-test-e2e');

    await page.getByLabel('Time for one move of a computer player, in seconds').fill('0.5');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await page.getByRole('status').getByText('The settings are saved.').waitFor();

    await page.goto(url);
    await choose(page.getByLabel('Who plays as player 2'), /stuck/i);
    await startMatch(studio);
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    await game.locator('[data-cell="4"]').press('Enter');
    await page
      .getByRole('status')
      .getByText(
        'The computer player "player-2" took longer than 0.5 s, so it played a random move.',
      )
      .waitFor();
  });
});
