import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { edit, main, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('the builds of a game in the Studio', () => {
  it('can be played beside the files as they are now', { timeout: 60_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const file = path.join(folder, 'game.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(
      file,
      JSON.stringify({ ...manifest, manifestVersion: 4, version: '0.1.0', name: 'Old name' }),
    );

    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    const select = page.getByLabel('Build', { exact: true });
    await select.waitFor();
    expect(await select.locator('option').allInnerTexts()).toEqual([
      'Latest (your files as they are now)',
    ]);
    execFileSync(process.execPath, [main, 'build', '--keep'], { cwd: folder, stdio: 'pipe' });
    edit(file, 'Old name', 'New name');
    await page.getByRole('heading', { name: 'New name' }).waitFor();
    // The Studio looks again when the developer returns from the terminal.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const built = select.locator('option', { hasText: '0.1.0, built' });
    await built.waitFor({ state: 'attached' });
    expect(await select.inputValue()).toBe('');

    await select.selectOption((await built.getAttribute('value')) ?? '');
    await page.getByRole('heading', { name: 'Old name' }).waitFor();
    await page.getByText('Against yourself').click();
    await startMatch(studio);
    await game.locator('[data-cell="4"]').press('Enter');
    await page.getByText('Move 2: Player 2').waitFor();
    expect(await page.locator('iframe').getAttribute('src')).toMatch(/-build-0-1-0\.localhost/);

    // The saved matches belong to the game, whatever was played.
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Center');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Load Center' }).waitFor();
    await page.getByRole('button', { name: 'Leave match' }).click();
    await select.selectOption('');
    await page.getByRole('heading', { name: 'New name' }).waitFor();
    await page.getByRole('button', { name: 'Continue Center' }).click();
    await page.getByText('Move 2: Player 2').waitFor();
  });
});
