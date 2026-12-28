import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished } from 'vitest';
import { commands, page } from 'vitest/browser';
import { PlayerBar, type BarPlayer } from '../../src/panels/player-bar.js';

const ANA: BarPlayer = { id: 'p1', name: 'Ana', note: 'You', isActive: false, isYou: true };
const BO: BarPlayer = { id: 'p2', name: 'Bo', note: 'Playing', isActive: true };
const CY: BarPlayer = { id: 'p3', name: 'Cy', note: 'Bot', isActive: false };

/** Shows them on a page with only the style of the tools, as on the platform. */
async function show(width: number) {
  await page.viewport(1200, 700);
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/dist/tools.css');
  document.head.append(style);
  const place = document.createElement('div');
  place.style.cssText = `display: flex; width: ${String(width)}px`;
  document.body.append(place);
  const root = createRoot(place);
  onTestFinished(async () => {
    root.unmount();
    place.remove();
    style.remove();
    await page.viewport(414, 896);
  });
  const render = (...players: BarPlayer[]) => {
    root.render(createElement(PlayerBar, { players }));
  };
  const renderToChoose = (onShow: (player: string) => void, ...players: BarPlayer[]) => {
    root.render(createElement(PlayerBar, { players, shown: 'p1', onShow }));
  };
  return Object.assign(render, { place, renderToChoose });
}

const all = page.getByRole('list', { name: 'Players' });
const current = page.getByRole('button');

it('shows all players when they fit', async () => {
  const render = await show(600);
  render(ANA, BO, CY);
  await expect.element(all.getByRole('listitem')).toHaveLength(3);
  await expect.element(current).not.toBeInTheDocument();
});

it('shows only the current player when they do not fit, and lists the others from the next on', async () => {
  const render = await show(220);
  render(ANA, BO, CY);
  await expect.element(current).toHaveAccessibleName('Bo Playing and 2 other players');
  await expect.element(all).not.toBeInTheDocument();
  await current.click();
  const others = page.getByRole('list', { name: 'Other players' }).getByRole('listitem');
  await expect.element(others).toHaveLength(2);
  expect(others.elements().map((one) => one.querySelector('.name')?.textContent)).toEqual([
    'Cy',
    'Ana',
  ]);
});

it('names you first when several are at turn, and the winner at the end', async () => {
  const render = await show(160);
  render(BO, { ...ANA, note: 'Your turn', isActive: true });
  await expect.element(current).toHaveAccessibleName('Ana Your turn and 1 other player');
  render(ANA, { ...BO, note: 'Winner', isActive: false, isWinner: true });
  await expect.element(current).toHaveAccessibleName('Bo Winner and 1 other player');
});

it('gives the current player their color, and the others none', async () => {
  const render = await show(600);
  render(ANA, { ...BO, color: { name: 'Lime', value: '#b4ee4b' } }, CY);
  await expect.element(all.getByRole('listitem')).toHaveLength(3);
  const borders = all
    .getByRole('listitem')
    .elements()
    .map((one) => getComputedStyle(one).borderTopColor);
  expect(borders[1]).toBe('rgb(180, 238, 75)');
  expect(borders[0]).toBe(borders[2]);
});

it('shows the game as the player that someone clicks, also from the list', async () => {
  const { place, renderToChoose } = await show(600);
  const clicked: string[] = [];
  renderToChoose((player) => clicked.push(player), ANA, BO, CY);
  await expect
    .element(all.getByRole('button', { name: 'Ana You' }))
    .toHaveAttribute('aria-pressed', 'true');
  await all.getByRole('button', { name: 'Cy Bot' }).click();
  place.style.width = '200px';
  await page.getByRole('button', { name: /and 2 other players/ }).click();
  const list = page.getByRole('list', { name: 'All players' });
  await expect.element(list.getByRole('listitem')).toHaveLength(3);
  await list.getByRole('button', { name: 'Bo Playing' }).click();
  expect(clicked).toEqual(['p3', 'p2']);
});

it('has no list for someone who plays alone', async () => {
  const render = await show(220);
  render(ANA);
  await expect.element(all).toBeVisible();
  await expect.element(current).not.toBeInTheDocument();
});

it('is always one row, and folds and unfolds with its room', async () => {
  const render = await show(1100);
  const many = Array.from({ length: 8 }, (_, index) => ({
    ...CY,
    id: `p${String(index)}`,
    name: `Player with a long name ${String(index)}`,
  }));
  const { place } = render;
  render(ANA, BO, CY);
  await expect.element(all).toBeVisible();
  const { height } = place.getBoundingClientRect();
  for (const width of [500, 200, 64, 500]) {
    place.style.width = `${String(width)}px`;
    await (width === 500 ? expect.element(all) : expect.element(current)).toBeVisible();
    expect(place.getBoundingClientRect().height).toBe(height);
    expect(place.scrollWidth).toBeLessThanOrEqual(width);
  }
  render(...many);
  await expect.element(current).toHaveAccessibleName(/^Player with a long name 0 Bot/);
  expect(place.getBoundingClientRect().height).toBe(height);
});
