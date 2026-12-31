import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, edit, startMatch, startStudio, useBrowser, type StudioPage } from './studio.js';

const open = useBrowser();

const RULES = 'core/src/rules/index.ts';
const CLIENT = 'client/dom/src/board.ts';
const FREE = 'if (state.board[cell] !== null)';

async function openGame(name: string) {
  const folder = createFolder();
  copyGame(name, folder);
  const studio = await open(await startStudio(folder));
  const change = (file: string, from: string, to: string) => {
    edit(path.join(folder, file), from, to);
  };
  return { ...studio, folder, studio, change };
}

/** Starts Tic-Tac-Toe for two people. */
async function openTwo() {
  const opened = await openGame('tic-tac-toe');
  await choose(opened.page.getByLabel('Who plays as player 2'), 'You');
  await startMatch(opened.studio);
  return opened;
}

/** The picture of the other player comes after the animation. Player 1 plays X, player 2 O. */
async function waitForTurn({ game }: Pick<StudioPage, 'game'>, player: number): Promise<void> {
  const mark = player === 1 ? 'X' : 'O';
  await game
    .getByText(new RegExp(`^(?:Your turn|Go on)\\. You play ${mark}\\.`))
    .waitFor({ state: 'attached' });
}

async function play({ game, page }: StudioPage, cell: number, move: number): Promise<void> {
  await waitForTurn({ game }, 2 - (move % 2));
  await game.locator(`[data-cell="${cell}"]`).press('Enter');
  await page.getByText(new RegExp(`^Move ${move + 1}:`)).waitFor();
}

describe('a change of the code during a match', () => {
  it('keeps the match when the client changes', async () => {
    const { page, game, studio, change } = await openTwo();
    await play(studio, 4, 1);
    change(CLIENT, '`Your turn. You play', '`Go on. You play');
    await game.getByText('Go on. You play O.').waitFor({ state: 'attached' });
    await page.getByText('Move 2: Player 2').waitFor();
    expect(await page.getByText('The rules have changed').count()).toBe(0);
    await play(studio, 0, 2);
  });

  it('repeats the match when the rules change, as far as possible', async () => {
    const { page, studio, change } = await openTwo();
    await play(studio, 4, 1);
    await play(studio, 0, 2);
    await play(studio, 8, 3);
    change(RULES, FREE, 'if (cell === 0 || state.board[cell] !== null)');
    await page
      .getByText(/continues from revision 1 of 3\. Revision 2 does not work .* CELL_OCCUPIED/)
      .waitFor();
    await page.getByText('Move 2: Player 2').waitFor();
    await play(studio, 1, 2);
  });

  it('shows a mistake in the code, and continues after the correction', async () => {
    const { page, studio, change } = await openTwo();
    await play(studio, 4, 1);
    change(RULES, FREE, 'if (state.board[cell] !== null');
    await page
      .getByRole('alert')
      .getByText(/src\/rules\/index\.ts/)
      .first()
      .waitFor();
    change(RULES, 'if (state.board[cell] !== null', FREE);
    await page.getByRole('alert').waitFor({ state: 'detached' });
    await page.getByText('Move 2: Player 2').waitFor();

    // This one appears only when somebody plays. No alert shows that the page has the new rules,
    // and the change can reach a busy computer late (#158), so the test waits for the new page.
    const reloaded = page.waitForEvent('framenavigated', {
      predicate: (frame) => frame !== page.mainFrame(),
    });
    change(RULES, FREE, `if (cell === 1) throw new Error('Oops');\n  ${FREE}`);
    await reloaded;
    await play(studio, 0, 2);
    await waitForTurn(studio, 1);
    await studio.game.locator('[data-cell="1"]').press('Enter');
    await page.getByRole('alert').getByText(/Oops/).first().waitFor();
    await page.getByRole('button', { name: 'Restart' }).click();
    await page.getByRole('alert').waitFor({ state: 'detached' });
    await play(studio, 0, 1);
  });
});

describe('the preview', () => {
  it('leaves nothing from an earlier match', async () => {
    const { page, game } = await openTwo();
    for (let round = 0; round < 3; round++) {
      await page.getByRole('button', { name: 'Restart' }).click();
      await page.getByText(/^Move 1:/).waitFor();
      // The old picture goes after its page has closed, which takes longer on a busy computer.
      await expect.poll(() => game.locator('.ttt').count(), { timeout: 15_000 }).toBe(1);
    }
    await page.getByRole('button', { name: 'Leave match' }).click();
    await game.locator('.ttt').waitFor({ state: 'detached' });
    expect(await game.locator('#stage > *').count()).toBe(0);
  });

  it('shows the game as on a phone', async () => {
    const { page, game, studio } = await openTwo();
    const getSize = () => game.locator('#stage').evaluate(() => [innerWidth, innerHeight]);
    // The frame takes its new size a moment after the choice.
    await page.getByRole('button', { name: 'Screen: Whole window' }).click();
    const menu = page.getByRole('dialog', { name: 'Screen' });
    await menu.getByRole('button', { name: 'iPhone SE' }).click();
    await expect.poll(getSize).toEqual([375, 667]);
    await menu.getByLabel('Height').fill('800');
    await expect.poll(getSize).toEqual([375, 800]);
    await menu.getByRole('button', { name: '1:1' }).click();
    await expect.poll(async () => new Set(await getSize()).size).toBe(1);
    await menu.getByRole('button', { name: 'iPhone SE' }).click();
    await menu.getByRole('button', { name: 'Turn it' }).click();
    await expect.poll(getSize).toEqual([667, 375]);
    await page.keyboard.press('Escape');
    // The screen is as large as a real phone, and the Studio makes it smaller when it must.
    await page.setViewportSize({ width: 600, height: 500 });
    const getWidth = async () => (await page.locator('iframe').boundingBox())?.width;
    await expect.poll(getWidth, { timeout: 15_000 }).toBeLessThanOrEqual(600);
    expect(await getSize()).toEqual([667, 375]);
    // The next match has the same screen, also after the page has loaded again.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await startMatch(studio);
    await expect.poll(getSize).toEqual([667, 375]);
  });

  it('names broken assets, and the game continues', async () => {
    const folder = createFolder();
    copyGame('ne-ljuti-se-covece', folder);
    writeFileSync(path.join(folder, 'client/assets/die-1.svg'), 'not a picture');
    writeFileSync(path.join(folder, 'client/assets/other.png'), 'not a picture');
    const studio = await open(await startStudio(folder));
    // The Pixi client loads all the pictures at its start, and the HTML client only those it shows.
    await choose(studio.page.getByLabel('Renderer'), 'Pixi');
    await startMatch(studio);
    await studio.page.getByText('The asset "die-1" cannot be loaded.').waitFor();
    await studio.page.getByText('The asset "other" cannot be loaded.').waitFor();
    await studio.page.getByText(/^Move \d/).waitFor();
  });

  it('survives an endless loop in the rules', async () => {
    const { page, studio, change } = await openTwo();
    await play(studio, 4, 1);
    change(RULES, FREE, `while (cell === 1);\n  ${FREE}`);
    await page.getByText('Move 2: Player 2').waitFor();
    await play(studio, 0, 2);
    await waitForTurn(studio, 1);
    // The answer of the stuck page never comes, so nothing may wait for it.
    void studio.game
      .locator('[data-cell="1"]')
      .press('Enter')
      .catch(() => undefined);
    await page.getByRole('button', { name: 'Load the game again' }).click();
    await page.getByText('Move 3: Player 1').waitFor();
    await play(studio, 2, 3);
  });
});
