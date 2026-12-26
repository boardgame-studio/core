import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { commands, page } from 'vitest/browser';
import { Select } from '../../src/select.js';

let cleanUp: () => void = () => undefined;
afterEach(() => {
  cleanUp();
});

it('opens its list above the tools, on a page with only the style of the tools', async () => {
  // Vitest leaves out imported styles.
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/dist/tools.css');
  document.head.append(style);
  const tools = document.createElement('div');
  tools.className = 'studio-tools';
  document.body.append(tools);
  const root = createRoot(tools);
  cleanUp = () => {
    root.unmount();
    tools.remove();
    style.remove();
  };
  const chosen: string[] = [];
  root.render(
    createElement(
      'div',
      { className: 'side', style: { height: 400 } },
      createElement(Select, {
        label: 'Speed',
        value: '1',
        options: [
          { value: '1', label: '1×' },
          { value: '2', label: '2×' },
        ],
        onChange: (value) => chosen.push(value),
      }),
    ),
  );

  await page.getByRole('combobox', { name: 'Speed' }).click();
  const option = page.getByRole('option', { name: '2×' });
  await expect.element(option).toBeVisible();
  // A click proves nothing: an open list takes the pointer, even when it is behind the tools.
  const list = page.getByRole('listbox').element();
  const side = tools.querySelector('.side');
  if (side === null) throw new Error('The page has no side panel.');
  expect(layerOf(list)).toBeGreaterThan(layerOf(side));

  await option.click();
  expect(chosen).toEqual(['2']);
});

function layerOf(element: Element): number {
  return Number(getComputedStyle(element).zIndex);
}
