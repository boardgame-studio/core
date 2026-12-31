import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished } from 'vitest';
import { useSelection, type Selection } from '../../src/ui/selection.js';

/** Uses the selection of a list, as a page does. */
function open(first: readonly string[]) {
  let now: Selection | null = null;
  const List = ({ listed }: { listed: readonly string[] }) => {
    now = useSelection(listed);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  const show = async (listed: readonly string[]) => {
    await act(async () => {
      root.render(createElement(List, { listed }));
      await Promise.resolve();
    });
  };
  onTestFinished(() => {
    root.unmount();
  });
  const get = () => {
    if (!now) throw new Error('The list is not there yet.');
    return now;
  };
  return {
    show,
    get,
    start: () => show(first),
    does: async (action: (selection: Selection) => void) => {
      await act(async () => {
        action(get());
        await Promise.resolve();
      });
    },
  };
}

it('selects single items, a row of them, and all', async () => {
  const { start, get, does } = open(['a', 'b', 'c', 'd']);
  await start();
  await does(({ toggle }) => {
    toggle('d');
  });
  await does(({ toggle }) => {
    toggle('b', true);
  });
  expect(get().ids).toEqual(['b', 'c', 'd']);
  expect(get().areAll).toBe(false);
  await does(({ toggle }) => {
    toggle('c');
  });
  expect(get().ids).toEqual(['b', 'd']);
  await does(({ selectAll }) => {
    selectAll();
  });
  expect(get().areAll).toBe(true);
  await does(({ clear }) => {
    clear();
  });
  expect(get().ids).toEqual([]);
});

it('has nothing selected that the list does not show', async () => {
  const { start, show, get, does } = open(['a', 'b']);
  await start();
  await does(({ selectAll }) => {
    selectAll();
  });
  await show(['b', 'c']);
  expect(get().ids).toEqual(['b']);
  expect(get().has('a')).toBe(false);
  await does(({ toggle }) => {
    toggle('c');
  });
  await show(['a', 'b', 'c']);
  expect(get().ids).toEqual(['b', 'c']);
});
