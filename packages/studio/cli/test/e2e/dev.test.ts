import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  changeJson as change,
  copyGame,
  createFolder,
  linkPackage,
} from '../../../project/test/game-folder.js';
import { choose, edit, main, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('bgs dev', () => {
  it('runs a game from a plain folder, and reloads it after each change', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText(/^Choose 3 more cards/).waitFor({ state: 'attached' });
    expect(await page.title()).toBe('Hearts - Boardgame Studio');

    edit(path.join(folder, 'client/dom/src/table.ts'), '`Choose ${', '`Pick ${');
    await game.getByText(/^Pick 3 more cards/).waitFor({ state: 'attached' });

    edit(
      path.join(folder, 'core/src/rules/index.ts'),
      'const PASS_SIZE = 3',
      'const PASS_SIZE = 2',
    );
    // The client takes the number of cards to pass from the rules.
    await game.getByText(/^Pick 2 more cards/).waitFor({ state: 'attached' });

    // A mistake is shown, and the server continues.
    const manifest = path.join(folder, 'game.json');
    edit(manifest, '"name": "Hearts"', '"name": ""');
    await page
      .getByRole('alert')
      .getByText(/has problems/)
      .waitFor();
    edit(manifest, '"name": ""', '"name": "My hearts"');
    await page.getByRole('heading', { name: 'My hearts' }).waitFor();
    // Only this message. The computer players still pass three cards, so the new rules refuse that.
    await page.getByText(/has problems/).waitFor({ state: 'detached' });
  });

  it('loads an asset again after a change', async () => {
    const folder = createFolder();
    copyGame('ne-ljuti-se-covece', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    // The Pixi client loads all the pictures at its start, and the HTML client only those it shows.
    await choose(page.getByLabel('Renderer'), 'Pixi');
    await startMatch(studio);
    await game.locator('[data-id="die"]').waitFor({ state: 'attached' });
    const asset = page.waitForRequest(/die-1\.svg/);
    edit(path.join(folder, 'client/assets/die-1.svg'), '<svg', '<!-- new --><svg');
    await asset;
  });

  it('runs one of several games in a repository', async () => {
    const repository = createFolder();
    const folder = path.join(repository, 'games/oware');
    mkdirSync(folder, { recursive: true });
    copyGame('oware', folder, { modules: repository });
    const studio = await open(await startStudio(folder));
    const { game } = studio;
    await startMatch(studio);
    await game.getByText('Your turn.').waitFor({ state: 'attached' });
  });

  it('runs a renderer from another folder, written in plain JavaScript', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    // A renderer of the protocol in plain JavaScript: the board as text, and a button per command.
    linkPackage(folder, 'text-tic-tac-toe', {
      'package.json': { name: 'text-tic-tac-toe', type: 'module', exports: { '.': './index.js' } },
      'index.js': TEXT_RENDERER,
    });
    change(path.join(folder, 'game.json'), {
      clients: [{ name: 'Text', kind: 'browser', package: 'text-tic-tac-toe' }],
    });
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText('Board .........').waitFor({ state: 'attached' });
    // The person plays the first free cell, and the computer answers.
    const over = game.getByText(/^Over/);
    // The computer waits a moment before each answer.
    for (let step = 0; step < 100 && !(await over.isVisible()); step++) {
      const button = game.getByRole('button', { name: /^Mark/ }).first();
      if (await button.isVisible()) await button.click();
      else await page.waitForTimeout(200);
    }
    await over.waitFor();
    // The Studio talks to the core, so its log works with any renderer.
    await page.getByRole('tab', { name: 'Log' }).click();
    await page
      .getByText(/mark placed/i)
      .first()
      .waitFor();
  });

  it('runs a game without a picture', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    change(path.join(folder, 'game.json'), { clients: [] });
    const studio = await open(await startStudio(folder));
    const { game } = studio;
    await startMatch(studio);
    await game.getByRole('button', { name: 'PLACE_MARK cell 4' }).waitFor({ state: 'attached' });
  });

  it('is not reachable for other computers and websites', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const url = await startStudio(folder);
    // Another website can give its own name the address of this computer.
    const { stdout } = await promisify(execFile)('curl', [
      ...['-s', '-o', '-', '-w', '%{http_code}'],
      ...['-H', 'Host: evil.example', `${new URL(url).origin}/core/src/rules/index.ts`],
    ]);
    expect(stdout).toMatch(/403$/);
  });

  it('explains a problem, and fails', async () => {
    const folder = createFolder();
    const failure = promisify(execFile)(process.execPath, [main, 'dev'], { cwd: folder });
    await expect(failure).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/is not a game folder/) as string,
    });
  });
});

const TEXT_RENDERER = `
export default {
  protocol: 2,
  async start(host, session) {
    const root = document.createElement('div');
    host.element.append(root);
    const remove = session.onMessage((message) => {
      if (message.type !== 'update') return;
      const { view, actions, result, revision } = message;
      const board = document.createElement('p');
      board.textContent = 'Board ' + view.board.map((owner) => (owner === null ? '.' : 'x')).join('');
      root.replaceChildren(board);
      if (result) {
        const end = document.createElement('p');
        end.textContent = 'Over: ' + (result.winners.join(', ') || 'nobody');
        root.append(end);
      }
      for (const action of actions) {
        const button = document.createElement('button');
        button.textContent = 'Mark ' + action.cell;
        button.addEventListener('click', () => session.send(action));
        root.append(button);
      }
      session.reportShown(revision);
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
