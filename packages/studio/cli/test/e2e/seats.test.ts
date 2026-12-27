import { expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

it('shows in the top bar whose turn it is, and who waits', async () => {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  const studio = await open(await startStudio(folder));
  const { page, game } = studio;
  const seats = page.getByRole('list', { name: 'Players', exact: true }).getByRole('listitem');
  expect(await seats.count()).toBe(0);
  await startMatch(studio);
  await seats.filter({ hasText: 'Player 2' }).getByText('Bot').waitFor();
  await page.getByRole('button', { name: 'Leave' }).press('Enter');
  await page.getByText('Against yourself').click();
  await startMatch(studio);
  const active = seats.and(page.locator('[aria-current]'));
  await active.filter({ hasText: 'Player 1' }).getByText('Your turn').waitFor();
  await seats.filter({ hasText: 'Player 2' }).getByText('Waiting').waitFor();
  await game.locator('[data-cell="4"]').press('Enter');
  await active.filter({ hasText: 'Player 2' }).getByText('Your turn').waitFor();
  await seats.filter({ hasText: 'Player 1' }).getByText('Waiting').waitFor();
  // The bar has the same height at every width. A small screen has room only for the current player.
  for (const width of [1400, 900, 700, 500, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const bar = page.getByRole('banner');
    expect((await bar.boundingBox())?.height).toBe(60);
    expect(await bar.evaluate((one) => one.scrollWidth <= one.clientWidth)).toBe(true);
  }
  await page.getByRole('button', { name: 'Player 2 Your turn and 1 other player' }).click();
  const others = page.getByRole('list', { name: 'Other players' }).getByRole('listitem');
  await others.filter({ hasText: 'Player 1' }).getByText('Waiting').waitFor();
  expect(await others.count()).toBe(1);
  expect(await seats.count()).toBe(0);
});
