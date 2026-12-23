import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { main, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

const BOTS = `
import { defineBots, type Bot } from '@boardgame-studio/sdk';
import { type Command } from './rules/index.js';

/** Plays the first free cell. */
const first: Bot<unknown, Command> = {
  chooseCommand: ({ actions }) => {
    const [action] = actions;
    if (!action) throw new Error('No move is left.');
    return Promise.resolve(action);
  },
};

export default defineBots([{ id: 'first', name: 'First free cell', bot: first }]);
`;

describe('a bundle in the Studio', () => {
  it('plays with the clients and bots of the bundle', { timeout: 60_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    writeFileSync(path.join(folder, 'core/src/bots.ts'), BOTS);
    const manifestFile = path.join(folder, 'game.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestFile, JSON.stringify({ ...manifest, bots: 'core/src/bots.ts' }));
    const output = execFileSync(process.execPath, [main, 'build'], {
      cwd: folder,
      encoding: 'utf8',
    });
    expect(output).toMatch(/Built Tic-tac-toe as tic-tac-toe@1\+\w{12} in /);

    const bundle = path.join(folder, '.bgs/bundle');
    const studio = await open(await startStudio(bundle));
    const { page, game } = studio;
    await page.getByText(/^tic-tac-toe@1\+\w{12}$/).waitFor();
    await page
      .getByLabel('Who plays as player 2')
      .selectOption({ label: 'Computer: First free cell' });
    await startMatch(studio);
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    await game.locator('[data-cell="4"]').press('Enter');
    // The bot of the bundle thinks in a worker, and takes the first free cell.
    await page.getByText(/^Move 2:/).waitFor();
    await game.locator('[data-cell="0"]').getByText('O').waitFor({ state: 'attached' });
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
  });
});
