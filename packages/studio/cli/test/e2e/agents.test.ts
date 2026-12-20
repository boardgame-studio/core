import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

const AGENTS = `
/** Never answers, so the page must stop it. */
export const stuck = {
  timeLimit: 500,
  chooseCommand: () => {
    for (;;) {
      // Thinks forever.
    }
  },
};
`;

describe('the agents of a game', () => {
  it('think in a worker, and get a random move when they are over their time', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    writeFileSync(path.join(folder, 'core/src/agents.ts'), AGENTS);
    const manifestFile = path.join(folder, 'game.json');
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestFile, JSON.stringify({ ...manifest, agents: 'core/src/agents.ts' }));

    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await page.getByLabel('Who plays as player 2').selectOption('stuck');
    await startMatch(studio);
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
    await game.locator('[data-cell="4"]').press('Enter');
    // The page stays responsive while the agent thinks, and goes on with a random move.
    await page
      .getByRole('status')
      .getByText(
        'The computer player "player-2" took longer than 0.5 s, so it played a random move.',
      )
      .waitFor();
    await page.getByText(/^Move 3:/).waitFor();
    await game.getByText('Your turn. You play X.').waitFor({ state: 'attached' });
  });
});
