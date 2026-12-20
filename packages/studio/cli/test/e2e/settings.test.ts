import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** Tic-tac-toe with a computer player that never answers, and has no time limit of its own. */
function createGame(): string {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  writeFileSync(
    path.join(folder, 'core/src/agents.ts'),
    'export const stuck = { chooseCommand: () => new Promise(() => undefined) };\n',
  );
  const manifestFile = path.join(folder, 'game.json');
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>;
  writeFileSync(manifestFile, JSON.stringify({ ...manifest, agents: 'core/src/agents.ts' }));
  return folder;
}

describe('the settings page', () => {
  it('stores a key that the page never shows, and gives computer players the chosen time', async () => {
    const home = createFolder();
    const url = await startStudio(createGame(), { home });
    const studio = await open(url);
    const { page, game } = studio;
    await page.goto(new URL('/settings', url).href);

    const key = page.getByLabel('API key');
    await key.fill('sk-ant-test-e2e');
    await page.getByRole('button', { name: 'Store key' }).click();
    await page.getByRole('status').getByText('The key is stored.').waitFor();
    await page.getByText(/A key is stored in/).waitFor();
    expect(await key.inputValue()).toBe('');
    expect(await page.content()).not.toContain('sk-ant-test-e2e');
    expect(readFileSync(path.join(home, '.env'), 'utf8')).toContain('sk-ant-test-e2e');

    await page.getByLabel('Time for one move of a computer player, in seconds').fill('0.5');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await page.getByRole('status').getByText('The settings are saved.').waitFor();

    await page.goto(url);
    await page.getByLabel('Who plays as player 2').selectOption('stuck');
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
