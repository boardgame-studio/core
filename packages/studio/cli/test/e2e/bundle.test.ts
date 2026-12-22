import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { main, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

const AGENTS = `
import type { PlayerAgent } from '@boardgame-studio/sdk';
import { type Command } from './rules/index.js';

/** Plays the first free cell. */
export const first: PlayerAgent<unknown, Command> = {
  chooseCommand: ({ actions }) => {
    const [action] = actions;
    if (!action) throw new Error('No move is left.');
    return Promise.resolve(action);
  },
};
`;

describe('a bundle in the Studio', () => {
  it('plays with the clients and agents of the bundle', { timeout: 60_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    writeFileSync(path.join(folder, 'core/src/agents.ts'), AGENTS);
    const manifestFile = path.join(folder, 'game.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestFile, JSON.stringify({ ...manifest, agents: 'core/src/agents.ts' }));
    const output = execFileSync(process.execPath, [main, 'build'], {
      cwd: folder,
      encoding: 'utf8',
    });
    expect(output).toMatch(/Built Tic-tac-toe as tic-tac-toe@1\+\w{12} in /);

    const bundle = path.join(folder, '.bgs/bundle');
    // A host offers the agents by name, without running the game's code.
    const written = JSON.parse(readFileSync(path.join(bundle, 'manifest.json'), 'utf8')) as {
      agentNames?: unknown;
    };
    expect(written.agentNames).toEqual(['first']);
    const studio = await open(await startStudio(bundle));
    const { page, game } = studio;
    await page.getByText(/^tic-tac-toe@1\+\w{12}$/).waitFor();
    await page.getByLabel('Who plays as player 2').selectOption('first');
    await startMatch(studio);
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    await game.locator('[data-cell="4"]').press('Enter');
    // The agent of the bundle thinks in a worker, and takes the first free cell.
    await page.getByText(/^Move 2:/).waitFor();
    await game.locator('[data-cell="0"]').getByText('O').waitFor({ state: 'attached' });
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
  });
});
