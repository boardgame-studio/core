import { expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

it('shows in the top bar whose turn it is, and who waits', async () => {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  const studio = await open(await startStudio(folder));
  const { page, game } = studio;
  const seats = page.getByRole('list', { name: 'Players' }).getByRole('listitem');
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
});
