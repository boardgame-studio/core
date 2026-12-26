import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  changeJson,
  copyGame,
  createFolder,
  linkPackage,
} from '../../../project/test/game-folder.js';
import { choose, showMoreSettings, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** A renderer that writes the color of each player. */
const COLOR_RENDERER = `
export default {
  protocol: 2,
  async start(host, session) {
    const root = document.createElement('pre');
    host.element.append(root);
    const remove = session.onMessage((message) => {
      if (message.type !== 'update') return;
      root.textContent = Object.entries(message.colors ?? {})
        .map(([id, { name }]) => message.names[id] + ' has ' + name)
        .join(', ');
      session.reportShown(message.revision);
    });
    return {
      async stop() {
        remove();
        root.remove();
      },
    };
  },
};
`;

describe('the colors of a game', () => {
  it('are chosen before the match, each by one seat', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    linkPackage(folder, 'color-text', {
      'package.json': { name: 'color-text', type: 'module', exports: { '.': './index.js' } },
      'index.js': COLOR_RENDERER,
    });
    changeJson(path.join(folder, 'game.json'), {
      manifestVersion: 4,
      clients: [{ name: 'Text', kind: 'browser', package: 'color-text' }],
      colors: [
        { id: 'red', name: 'Red', value: '#e53935' },
        { id: 'blue', name: 'Blue', value: '#1e88e5' },
        { id: 'green', name: 'Green', value: '#43a047' },
      ],
    });
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await showMoreSettings(page);
    const second = page.getByLabel('Color of player 2');
    await choose(second, 'Red');
    await page.getByLabel('Color of player 1').click();
    const taken = page.getByRole('option', { name: /^Red/ });
    expect(await taken.textContent()).toBe('Red (Player 2)');
    expect(await taken.isDisabled()).toBe(true);
    await page.keyboard.press('Escape');
    await startMatch(studio);
    await game.getByText('Player 1 has Blue, Player 2 has Red').waitFor();

    // The Studio keeps the choice for the next match.
    await page.reload();
    await expect.poll(() => second.textContent()).toBe('Red');
  });
});
