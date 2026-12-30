import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished, vi } from 'vitest';
import { page } from 'vitest/browser';
import { ProjectCard, ProjectGrid } from '../../src/ui/project-card.js';

function show(view: 'board' | 'list') {
  const place = document.createElement('div');
  document.body.append(place);
  const root = createRoot(place);
  onTestFinished(() => {
    root.unmount();
    place.remove();
  });
  const onOpen = vi.fn<() => void>();
  const onRemove = vi.fn<() => void>();
  root.render(
    createElement(ProjectGrid, {
      view,
      children: createElement(ProjectCard, {
        view,
        title: 'Harbor',
        link: (content, className) =>
          createElement('button', { type: 'button', className, onClick: onOpen }, content),
        cover: null,
        tags: ['cards', 'bluffing', 'trading', 'economy'],
        actions: createElement('button', { type: 'button', onClick: onRemove }, 'Remove'),
      }),
    }),
  );
  return { place, onOpen, onRemove };
}

it.each([
  ['board', '+1', 'and economy'],
  ['list', '+2', 'and trading, economy'],
] as const)('has a picture and says how many more tags there are: %s', async (view, more, said) => {
  const { place, onOpen, onRemove } = show(view);
  await expect.element(page.getByText('cards')).toBeVisible();
  await expect.element(page.getByText(more)).toBeInTheDocument();
  await expect.element(page.getByText(said)).toBeInTheDocument();
  // Without a cover, a picture stands in for it.
  expect(place.querySelector('li > :first-child svg')).not.toBeNull();
  await page.getByRole('button', { name: 'Remove' }).click();
  expect(onRemove).toHaveBeenCalledOnce();
  expect(onOpen).not.toHaveBeenCalled();
  await page.getByRole('button', { name: 'Harbor' }).click();
  expect(onOpen).toHaveBeenCalledOnce();
});
