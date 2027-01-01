import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { SearchField } from '../../src/panels/search-field.js';

let cleanUp: () => void = () => undefined;
afterEach(() => {
  cleanUp();
});

it('leads with the keys from a field to its value', async () => {
  const box = document.createElement('div');
  document.body.append(box);
  const root = createRoot(box);
  cleanUp = () => {
    root.unmount();
    box.remove();
  };
  const entries = ['longshot', 'prism'].map((company, index) => ({
    ...{ revision: index + 1, player: 'a', title: '', isUndone: false },
    command: { type: 'BUY', company },
    events: [],
  }));
  function Example() {
    const [text, setText] = useState('');
    return createElement(SearchField, { entries, types: [], names: {}, text, onChange: setText });
  }
  root.render(createElement(Example));

  const field = page.getByRole('searchbox', { name: 'Search the moves' });
  await field.click();
  await expect.element(page.getByRole('option', { name: /^company:/ })).toBeVisible();
  await userEvent.keyboard('com{ArrowDown}{Enter}');
  await expect.element(field).toHaveValue('company: ');
  await expect.element(page.getByRole('option', { name: /"prism"/ })).toBeVisible();
  await userEvent.keyboard('lo{ArrowDown}{Tab}');
  await expect.element(field).toHaveValue('company: "longshot"');
  await expect.element(field).toHaveFocus();
  expect(page.getByRole('option').elements()).toHaveLength(0);

  // Escape only closes the list, and a click chooses too.
  await field.fill('pri');
  await userEvent.keyboard('{Escape}');
  expect(page.getByRole('option').elements()).toHaveLength(0);
  await expect.element(field).toHaveValue('pri');
  await userEvent.keyboard('{ArrowDown}');
  await page.getByRole('option', { name: /company: "prism"/ }).click();
  await expect.element(field).toHaveValue('company: "prism"');
});
