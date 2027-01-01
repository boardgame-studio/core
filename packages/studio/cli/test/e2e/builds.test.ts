import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import {
  choose,
  edit,
  main,
  readOptions,
  startMatch,
  startStudio,
  useBrowser,
  openTools,
} from './studio.js';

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
    expect(await readOptions(select)).toEqual(['Latest (your files as they are now)']);
    execFileSync(process.execPath, [main, 'build', '--keep'], { cwd: folder, stdio: 'pipe' });
    edit(file, 'Old name', 'New name');
    await page.getByRole('heading', { name: 'New name' }).waitFor();
    // The Studio looks again when the developer returns from the terminal.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(async () => (await readOptions(select)).length).toBe(2);
    await select.getByText('Latest (your files as they are now)').waitFor();

    await choose(select, /^0\.1\.0, built/);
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
    await choose(select, /^Latest/);
    await page.getByRole('heading', { name: 'New name' }).waitFor();
    await page.getByRole('button', { name: 'Continue Center' }).click();
    await openTools(page);
    await page.getByText('Move 2: Player 2').waitFor();
  });

  it('play their own matches again after the rules changed', { timeout: 90_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const file = path.join(folder, 'game.json');
    const rules = path.join(folder, 'core/src/rules/index.ts');
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...manifest, manifestVersion: 4, version: '0.1.0' }));
    const build = () => {
      execFileSync(process.execPath, [main, 'build', '--keep'], { cwd: folder, stdio: 'pipe' });
    };
    build();
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    const frame = page.locator('iframe');
    const bar = page.getByRole('region', { name: 'Replay' });
    const note = bar.getByRole('button', { name: 'Plays with the build 0.1.0' });
    const close = page.getByRole('button', { name: 'Close replay' });
    const watch = page
      .getByRole('region', { name: 'Replays' })
      .getByRole('button', { name: /^Watch / });
    const play = async (cells: readonly number[]) => {
      await page.getByText('Against yourself').click();
      await startMatch(studio);
      await page.getByRole('tab', { name: 'Commands' }).click();
      for (const cell of cells) {
        const command = `{"type":"PLACE_MARK","cell":${cell}}`;
        await page.getByRole('button', { name: `Send ${command}` }).click();
        await page.getByRole('status').getByText(command).waitFor();
      }
    };
    await play([4, 0]);
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Early');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Load Early' }).waitFor();
    await page.getByRole('button', { name: 'Leave match' }).click();

    // While the designer works on the version, the files play it as long as they give the same match.
    await watch.last().click();
    await bar.getByText('Revision 0 of 2').waitFor();
    expect(await note.count()).toBe(0);
    await close.click();

    const changeAndLoad = async (change: () => void) => {
      const loaded = page.waitForEvent('framenavigated', (one) => one !== page.mainFrame());
      change();
      await loaded;
    };
    const changes = [
      // The rules change what an event says, in the version that the designer works on.
      () => {
        edit(
          rules,
          "{ type: 'MARK_PLACED', playerId, cell }",
          "{ type: 'MARK_PLACED', playerId, cell, extra: 1 }",
        );
      },
      () => {
        edit(file, '"version":"0.1.0"', '"version":"0.2.0"');
      },
    ];
    for (const change of changes) {
      await changeAndLoad(change);
      await watch.last().click();
      await note.waitFor();
      await bar.getByText('Revision 0 of 2').waitFor();
      expect(await bar.getByRole('alert').count()).toBe(0);
      expect(await frame.getAttribute('src')).toMatch(/-build-0-1-0\.localhost/);
      await close.click();
      await page
        .getByLabel('Build', { exact: true })
        .getByText(/^Latest/)
        .waitFor();
      expect(await frame.getAttribute('src')).not.toMatch(/-build-/);
    }

    // A playtest waits while the page of the build is there, and goes on after it.
    await play([8]);
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Replay Early' }).click();
    await note.waitFor();
    await close.click();
    await page.getByText('Move 2: ').waitFor();
    await game.locator('[data-cell="8"]:not([aria-label*="empty"])').waitFor();
    await page.getByRole('button', { name: 'Leave match' }).click();

    // A newer build of the same version has other rules than the match. The files show it then.
    edit(file, '"version":"0.2.0"', '"version":"0.1.0"');
    build();
    edit(file, '"version":"0.1.0"', '"version":"0.3.0"');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await watch.last().click();
    await bar
      .getByRole('alert')
      .getByText(/The build 0\.1\.0 gives another match too/)
      .waitFor();
    expect(await frame.getAttribute('src')).not.toMatch(/-build-/);
    // The page loads again after a change of a file, and it is still the same replay.
    edit(rules, 'extra: 1', 'extra: 22');
    await bar.getByRole('alert').getByText('22', { exact: true }).waitFor();
    expect(
      await bar
        .getByRole('alert')
        .getByText(/The build 0\.1\.0/)
        .count(),
    ).toBe(1);
  });
});
