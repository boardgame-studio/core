import { Code, Play } from 'lucide-react';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { ProjectMenu, type MenuPage } from '../../src/project-menu.js';
import { ShownMatchContext, type KeptPanel } from '../../src/side-panel.js';

const PAGES: readonly MenuPage[] = [
  { id: 'code', title: 'Code', icon: Code, tone: 'make', note: 'Not saved' },
  { id: 'playtest', title: 'Playtest', icon: Play, tone: 'play' },
];

/** Shows it on a page with only the style of the tools, as on the website. */
async function show(options: { kept?: KeptPanel; hasDrawer?: boolean; width?: number } = {}) {
  const { width = 1200, ...props } = options;
  await page.viewport(width, 700);
  localStorage.clear();
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/dist/tools.css');
  document.head.append(style);
  const place = document.createElement('div');
  place.className = 'studio-tools';
  document.body.append(place);
  const root = createRoot(place);
  const onOpen = vi.fn<(id: string) => void>();
  onTestFinished(async () => {
    root.unmount();
    place.remove();
    style.remove();
    await page.viewport(414, 896);
  });
  const render = (match: object | null = null) => {
    root.render(
      createElement(
        ShownMatchContext,
        { value: match },
        createElement(ProjectMenu, {
          title: 'Gem Rivals',
          pages: PAGES,
          shown: 'code',
          others: [createElement('button', { key: 'all', type: 'button' }, 'All games')],
          linkTo: ({ id }, content) =>
            createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  onOpen(id);
                },
              },
              content,
            ),
          ...props,
        }),
      ),
    );
  };
  render();
  return { render, onOpen };
}

const fold = page.getByRole('button', { name: 'Fold the menu' });
const unfold = page.getByRole('button', { name: 'Open the menu' });
const playtest = page.getByRole('button', { name: 'Playtest' });

it('leads to the pages, and shows the open one', async () => {
  const { onOpen } = await show();
  await expect
    .element(page.getByRole('button', { name: 'Code' }))
    .toHaveAttribute('aria-current', 'page');
  await expect
    .element(page.getByRole('button', { name: 'Code' }))
    .toHaveAccessibleDescription('Not saved');
  await playtest.click();
  expect(onOpen).toHaveBeenCalledExactlyOnceWith('playtest');
});

it('folds to icons that keep their names, and remembers it', async () => {
  await show();
  await fold.click();
  await expect.element(unfold).toBeVisible();
  await expect.element(playtest).toBeVisible();
  expect(playtest.element().getBoundingClientRect().width).toBe(44);
  expect(JSON.parse(localStorage.getItem('bgs:side:menu') ?? '{}')).toEqual({ isCollapsed: true });
});

it('starts and is kept where the page says, without the storage', async () => {
  const save = vi.fn<KeptPanel['save']>();
  await show({ kept: { start: { isCollapsed: true }, save } });
  await unfold.click();
  await expect.element(fold).toBeVisible();
  expect(save).toHaveBeenCalledExactlyOnceWith({ isCollapsed: false });
  expect(localStorage.length).toBe(0);
});

it('folds for a match, and is as before after it', async () => {
  const { render } = await show();
  await expect.element(fold).toBeVisible();
  const match = {};
  render(match);
  await expect.element(unfold).toBeVisible();
  // Opened by hand, it stays open for this match, also when another page covers it for a while.
  await unfold.click();
  render(null);
  render(match);
  await expect.element(fold).toBeVisible();
  render({});
  await expect.element(unfold).toBeVisible();
  render(null);
  await expect.element(fold).toBeVisible();
});

it('leads to the other games', async () => {
  await show();
  await page.getByRole('button', { name: 'Gem Rivals. Choose another game' }).click();
  await expect.element(page.getByRole('menuitem', { name: 'All games' })).toBeVisible();
});

it('is a drawer on a phone, which closes with a choice', async () => {
  const { onOpen } = await show({ hasDrawer: true, width: 400 });
  await expect.element(playtest).not.toBeInTheDocument();
  await page.getByRole('button', { name: 'Gem Rivals, Code' }).click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
  await playtest.click();
  expect(onOpen).toHaveBeenCalledExactlyOnceWith('playtest');
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  await page.getByRole('button', { name: 'Gem Rivals, Code' }).click();
  await userEvent.keyboard('{Escape}');
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
});
