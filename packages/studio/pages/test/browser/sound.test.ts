import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { SoundButton } from '../../src/sound/sound-button.js';
import {
  changeSound,
  DEFAULT_SOUND,
  followStore,
  readSound,
  readVolumes,
  type SoundChoice,
} from '../../src/sound/volumes.js';

afterEach(() => {
  localStorage.removeItem('bgs:sound');
});

async function show() {
  // A phone has no menu for the volume.
  await page.viewport(1000, 700);
  // Vitest leaves out imported styles.
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/dist/tools.css');
  document.head.append(style);
  const place = document.createElement('div');
  document.body.append(place);
  const root = createRoot(place);
  onTestFinished(() => {
    root.unmount();
    place.remove();
    style.remove();
  });
  root.render(createElement(SoundButton));
}

it('is on at first, and one click turns all sound off and on again', async () => {
  await show();
  expect(readVolumes()).toEqual({ effects: 0.8, music: 0.4 });
  await page.getByRole('button', { name: 'Turn the sound off' }).click();
  expect(readVolumes()).toEqual({ effects: 0, music: 0 });
  await page.getByRole('button', { name: 'Turn the sound on' }).click();
  expect(readVolumes()).toEqual({ effects: 0.8, music: 0.4 });
});

it('has a menu with both volumes, also on a page with only the style of the tools', async () => {
  await show();
  await expect.element(page.getByRole('button', { name: 'Volume' })).toBeVisible();
  const menu = page.getByRole('button', { name: 'Volume' });
  const speaker = page.getByRole('button', { name: 'Turn the sound off' });
  // Side by side.
  expect(menu.element().getBoundingClientRect().top).toBe(
    speaker.element().getBoundingClientRect().top,
  );
  await menu.click();
  const music = page.getByRole('slider', { name: 'Music' });
  await expect.element(music).toHaveValue('40');
  expect(getComputedStyle(page.getByRole('dialog').element()).display).toBe('grid');
  await music.fill('0');
  expect(readVolumes()).toEqual({ effects: 0.8, music: 0 });
  await userEvent.keyboard('{Escape}');
  await page.getByRole('button', { name: 'Turn the sound off' }).click();
  await page.getByRole('button', { name: 'Volume' }).click();
  // Only what the player moves is on again.
  await music.fill('50');
  expect(readVolumes()).toEqual({ effects: 0, music: 0.5 });
  await expect.element(page.getByRole('button', { name: 'Turn the sound off' })).toBeVisible();
});

it('follows a store for pages that do not share their storage', async () => {
  let kept: unknown = { ...DEFAULT_SOUND, isOn: false };
  const writes: SoundChoice[] = [];
  const stop = followStore({
    read: () => Promise.resolve(kept),
    write: (choice) => {
      writes.push(choice);
      return Promise.resolve();
    },
  });
  onTestFinished(stop);
  await vi.waitFor(() => {
    expect(readSound().isOn).toBe(false);
  });
  // It does not write what it has just read.
  expect(writes).toEqual([]);
  changeSound({ isOn: true, music: 1 });
  expect(writes).toEqual([{ isOn: true, effects: 0.8, music: 1 }]);
  kept = { isOn: true, effects: 'loud', music: 0.2 };
  window.dispatchEvent(new Event('focus'));
  await vi.waitFor(() => {
    expect(readSound()).toEqual({ isOn: true, effects: 0.8, music: 0.2 });
  });
  expect(writes).toHaveLength(1);
  stop();
  changeSound({ isOn: false });
  expect(writes).toHaveLength(1);
});
