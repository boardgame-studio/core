import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  changeJson,
  copyGame,
  createFolder,
  linkPackage,
} from '../../../project/test/game-folder.js';
import {
  choose,
  showMoreSettings,
  startMatch,
  startStudio,
  useBrowser,
  type StudioPage,
  openTools,
} from './studio.js';

const open = useBrowser();

/** A renderer of the protocol for any game: the view as JSON, and a button for each command. */
const TEXT_RENDERER = `
export default {
  protocol: 2,
  async start(host, session) {
    const root = document.createElement('pre');
    host.element.append(root);
    const remove = session.onMessage((message) => {
      if (message.type !== 'update') return;
      root.textContent = 'Text view of ' + message.playerId + ' at ' + message.revision;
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

/** The text of a tab of the tools. */
async function readTab({ page }: StudioPage, name: string): Promise<string> {
  await page.getByRole('tab', { name }).click();
  return page.getByRole('tabpanel').innerText();
}

describe('the renderers of a game', () => {
  it('show the same match, and the Studio shows the same log and timeline', async () => {
    const folder = createFolder();
    copyGame('three-fronts', folder);
    linkPackage(folder, 'three-fronts-text', {
      'package.json': { name: 'three-fronts-text', type: 'module', exports: { '.': './index.js' } },
      'index.js': TEXT_RENDERER,
    });
    changeJson(path.join(folder, 'game.json'), {
      clients: [
        { name: 'HTML', kind: 'browser', module: 'client/dom/src/index.ts' },
        { name: 'Text', kind: 'browser', package: 'three-fronts-text' },
      ],
    });
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    // Two computer players make the moves.
    await showMoreSettings(page);
    await choose(page.getByLabel('Who plays as player 1'), /^Bot: Random/);
    await choose(page.getByLabel('Renderer'), 'HTML');
    await startMatch(studio);
    await page.getByText(/^Move 5:/).waitFor();
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Battle');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const log = await readTab(studio, 'Log');
    const timeline = await readTab(studio, 'Timeline');
    expect(log).toMatch(/played/);

    // The match continues from where it is, with the other renderer.
    await choose(page.getByLabel('Renderer'), 'Text');
    await game.getByText(/^Text view of/).waitFor({ state: 'attached' });
    // The page sends its report of the match a moment after the renderer has started.
    await expect.poll(() => readTab(studio, 'Log')).toBe(log);
    await expect.poll(() => readTab(studio, 'Timeline')).toBe(timeline);

    // The saved match, watched with both renderers.
    await page.getByRole('tab', { name: 'Saves' }).click();
    await page.getByRole('button', { name: 'Replay Battle' }).click();
    await openTools(page);
    await page.getByText(/^Revision 0 of/).waitFor();
    await game.getByText(/^Text view of .* at 0$/).waitFor({ state: 'attached' });
    await expect
      .poll(() => readTab(studio, 'Timeline'), { timeout: 15_000 })
      .toMatch(/DEPLOY|PLAY/);
    const replayed = await readTab(studio, 'Timeline');
    await choose(page.getByLabel('Renderer'), 'HTML');
    await game.getByText(/^Text view of/).waitFor({ state: 'detached' });
    // The renderer loads the source of the game, which takes longer on a busy machine.
    await expect.poll(() => readTab(studio, 'Timeline'), { timeout: 15_000 }).toBe(replayed);
  });
});
