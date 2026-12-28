import { describe, expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { choose, showMoreSettings, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

describe('the start of a match', () => {
  it('uses the seats and options that the developer chooses', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const url = await startStudio(folder);
    const studio = await open(url);
    const { page, game } = studio;

    await showMoreSettings(page);
    await page.getByLabel('Name of player 1').fill('Ana');
    await choose(page.getByLabel('Who plays as player 2'), 'You');
    await page.getByLabel('Points to end').fill('20');
    await page.getByLabel('Seed').fill('same');
    await startMatch(studio);
    await game.getByText(/^Choose 3 more cards/).waitFor({ state: 'attached' });
    const tools = page.getByRole('complementary', { name: 'Tools' });
    await tools.getByRole('button', { name: 'About this match' }).click();
    const about = page.getByRole('dialog');
    expect(await about.innerText()).toMatch(/Ana\s+Person[^]*Seed\s+same[^]*target\s+20/);
    await page.keyboard.press('Escape');
    await about.waitFor({ state: 'detached' });
    // The button gets the focus back in a timer, which must not take it from the game.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));

    /** The cards of the first player, who is always on the screen at the start. */
    const hand = game.getByRole('group', { name: 'Your hand' }).getByRole('button');
    const getCards = () =>
      hand.evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')));
    const cards = await getCards();
    // A chosen card shows when the new match is there. The number of the move does not, because the
    // computer players move at once.
    await hand.first().press('Enter');
    await game.getByText(/^Choose 2 more cards/).waitFor({ state: 'attached' });
    await tools.getByRole('button', { name: 'Restart' }).click();
    await game.getByText(/^Choose 3 more cards/).waitFor({ state: 'attached' });
    expect(await getCards()).toEqual(cards);

    // The choices stay for the next match, also after a visit to another page.
    await tools.getByRole('button', { name: 'Leave match' }).click();
    expect(await page.getByLabel('Name of player 1').inputValue()).toBe('Ana');
    await page.reload();
    expect(await page.getByLabel('Name of player 1').inputValue()).toBe('Ana');
    expect(await page.getByLabel('Points to end').inputValue()).toBe('20');
  });

  it('works with the keyboard', async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await showMoreSettings(page);
    await page.getByLabel('Seed').press('Enter');
    await game.getByText(/^Your turn/).waitFor({ state: 'attached' });
    await page.getByRole('button', { name: 'Restart' }).press('Tab');
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'New playtest' }).waitFor();
  });

  it('explains settings that the game refuses', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const studio = await open(await startStudio(folder));
    const { page } = studio;
    // The form checks the limits itself, so a wrong value needs a way around it.
    await page.getByLabel('Points to end').fill('0');
    await page.locator('form').evaluate((form: HTMLFormElement) => {
      form.noValidate = true;
    });
    await page.getByRole('button', { name: 'Start the playtest' }).press('Enter');
    await page
      .getByRole('alert')
      .getByText(/target/)
      .waitFor();
  });
});
