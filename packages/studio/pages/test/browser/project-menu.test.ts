import { Code, Play } from 'lucide-react';
import { createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { showKeys, type Shortcut } from '../../src/keys.js';
import { ProjectMenu, type MenuPage } from '../../src/project-menu.js';
import { ShownMatchContext, type KeptPanel } from '../../src/side-panel.js';

const PAGES: readonly MenuPage[] = [
  { id: 'code', title: 'Code', icon: Code, tone: 'make', note: 'Not saved' },
  {
    id: 'playtest',
    title: 'Playtest',
    icon: Play,
    tone: 'play',
    note: 'A simulation runs',
    isRunning: true,
  },
];

interface Options {
  kept?: KeptPanel;
  hasDrawer?: boolean;
  width?: number;
  games?: readonly string[];
  pages?: readonly MenuPage[];
  shortcuts?: Partial<Record<'games' | 'all' | 'fold', Shortcut>>;
}

const GAMES = ['Oware', 'Hearts', 'Tablić', 'Chess', 'Pig'];

/** Shows it on a page with only the theme and the style of the tools, as on the website. */
async function show(options: Options = {}) {
  const { width = 1200, games = GAMES, ...props } = options;
  await page.viewport(width, 700);
  localStorage.clear();
  const style = document.createElement('style');
  const [theme, tools] = await Promise.all([
    commands.readFile(
      'packages/studio/pages/node_modules/@boardgame-studio/design-system/src/theme.css',
    ),
    commands.readFile('packages/studio/pages/dist/tools.css'),
  ]);
  // The fonts are not needed here.
  style.textContent = theme.replace(/@import [^;]+;/g, '') + tools;
  document.head.append(style);
  const place = document.createElement('div');
  place.className = 'studio-tools';
  document.body.append(place);
  const root = createRoot(place);
  const onOpen = vi.fn<(id: string) => void>();
  const onOther = vi.fn<(id: string) => void>();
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
          title: 'Harbor',
          pages: PAGES,
          shown: 'code',
          others: games.map((title) => ({
            id: title,
            title,
            link: (content: ReactNode) =>
              createElement(
                'button',
                {
                  type: 'button',
                  onClick: () => {
                    onOther(title);
                  },
                },
                content,
              ),
          })),
          all: (content) => createElement('button', { type: 'button' }, content),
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
  return { render, onOpen, onOther };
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

it('has a light that turns around a page where something runs', async () => {
  await show();
  await expect.element(playtest).toHaveAccessibleDescription('A simulation runs');
  const element = playtest.element();
  expect(element.querySelector('.note')).toBeNull();
  const angle = () => getComputedStyle(element, '::after').getPropertyValue('--running-angle');
  const before = angle();
  await expect.poll(angle).not.toBe(before);
});

it('keeps its width, whatever is beside it and whatever goes on in a page', async () => {
  await show();
  await expect.element(playtest).toBeVisible();
  const menu = playtest.element().closest('.menu');
  const place = document.querySelector<HTMLElement>('.studio-tools');
  if (!menu || !place) throw new Error('There is no menu.');
  // As the page of a project on the website.
  place.style.display = 'flex';
  const wide = document.createElement('main');
  wide.style.minWidth = '0';
  place.append(wide);
  const measure = () => menu.getBoundingClientRect().width;
  const before = measure();
  wide.textContent = 'A long line of a report. '.repeat(100);
  expect(measure()).toBe(before);
  const name = page.getByText('Code').element();
  const left = name.getBoundingClientRect();
  document.querySelector('.menu .note')?.remove();
  expect(name.getBoundingClientRect().width).toBe(left.width);
  expect(measure()).toBe(before);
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

it('stays as it is when a match opens and closes', async () => {
  const { render } = await show();
  render({});
  await expect.element(fold).toBeVisible();
  await fold.click();
  render(null);
  await expect.element(unfold).toBeVisible();
  render({});
  await expect.element(unfold).toBeVisible();
});

it('is not covered by the bar of a narrow window', async () => {
  await show({ hasDrawer: true });
  await playtest.click();
  await expect.element(page.getByRole('button', { name: 'Harbor, Code' })).not.toBeInTheDocument();
});

it('can search among few games too', async () => {
  await show({ games: ['Oware'] });
  await page.getByRole('button', { name: 'Harbor. Choose another game' }).click();
  await expect.element(page.getByRole('searchbox', { name: 'Find a project' })).toBeVisible();
});

it('finds the other games, and leads to them and to all of them', async () => {
  const { onOther } = await show();
  const open = page.getByRole('button', { name: 'Harbor. Choose another game' });
  await open.click();
  await expect.element(page.getByRole('button', { name: 'All your projects' })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Find a project' });
  await expect.element(search).toHaveFocus();
  await search.fill('nothing');
  await expect.element(page.getByText('No project fits.')).toBeVisible();
  await search.fill('tablic');
  await expect.element(page.getByRole('button', { name: 'Oware' })).not.toBeInTheDocument();
  await userEvent.keyboard('{Enter}');
  expect(onOther).toHaveBeenCalledExactlyOnceWith('Tablić');
  await expect.element(search).not.toBeInTheDocument();
  await open.click();
  await userEvent.keyboard('{ArrowDown}');
  await expect.element(page.getByRole('button', { name: 'Chess' })).toHaveFocus();
});

it('is a drawer on a phone, which closes with a choice', async () => {
  const { onOpen } = await show({ hasDrawer: true, width: 400 });
  await expect.element(playtest).not.toBeInTheDocument();
  await page.getByRole('button', { name: 'Harbor, Code' }).click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
  await playtest.click();
  expect(onOpen).toHaveBeenCalledExactlyOnceWith('playtest');
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  await page.getByRole('button', { name: 'Harbor, Code' }).click();
  await userEvent.keyboard('{Escape}');
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
});

it('names the keys of an item on hover, and for a screen reader', async () => {
  const shortcut = { text: '⌘4', keys: 'Meta+4' };
  await show({
    pages: PAGES.map((own) => (own.id === 'playtest' ? { ...own, shortcut } : own)),
    shortcuts: { games: { text: '⌘P', keys: 'Meta+P' }, fold: { text: '⌘B', keys: 'Meta+B' } },
  });
  await expect.element(playtest).toHaveAttribute('aria-keyshortcuts', 'Meta+4');
  // The keys are no part of the name.
  await expect.element(playtest).toHaveAccessibleName('Playtest');
  const keys = playtest.element().querySelector('.keys');
  if (!keys) throw new Error('The item has no keys.');
  expect(getComputedStyle(keys).opacity).toBe('0');
  await userEvent.hover(playtest);
  expect(getComputedStyle(keys).opacity).toBe('0');
  showKeys(true);
  onTestFinished(() => {
    showKeys(false);
  });
  const areAllShown = () =>
    [...document.querySelectorAll('.menu .keys')].map((own) => [
      own.textContent,
      own.checkVisibility({ opacityProperty: true }),
    ]);
  const all = [
    ['⌘P', true],
    ['⌘4', true],
    ['⌘B', true],
  ];
  expect(areAllShown()).toEqual(all);
  await fold.click();
  await expect.element(playtest).toHaveAttribute('title', 'Playtest');
  await expect.element(unfold).toHaveAttribute('title', 'Open the menu');
  expect(areAllShown()).toEqual(all);
  showKeys(false);
  expect(getComputedStyle(keys).opacity).toBe('0');
});
