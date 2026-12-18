import type {
  GamePresentationModel,
  InteractionIntent,
  OverlayNode,
  ScreenNode,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { mountRenderer } from './stage.js';

const size = { width: 400, height: 300 };
const button = (name: string) => page.getByRole('button', { name, exact: true });
const press = (name: string) => {
  (button(name).element() as HTMLElement).click();
};

const action = (id: string): ScreenNode => ({
  id,
  kind: 'button',
  text: id,
  interaction: { activate: true },
});

const show = (overlay: OverlayNode): GamePresentationModel => ({
  version: 1,
  revision: 0,
  world: {
    background: '#20303c',
    children: [
      {
        id: 'cell',
        kind: 'shape',
        label: 'Cell',
        x: 60,
        y: 60,
        form: { type: 'circle', radius: 40 },
        fill: '#3e6b89',
        interaction: { activate: true },
      },
    ],
  },
  screen: { panels: [], overlays: [overlay] },
});

async function mount(model: GamePresentationModel) {
  const { renderer } = await mountRenderer(size);
  const intents: InteractionIntent[] = [];
  renderer.onIntent((intent) => intents.push(intent));
  await renderer.render(model);
  return { renderer, intents };
}

describe('an overlay', () => {
  it('is closed by its close button', async () => {
    const { intents } = await mount(
      show({ id: 'help', kind: 'overlay', style: 'drawer', title: 'Help', children: [] }),
    );
    press('Close');
    expect(intents).toEqual([{ type: 'dismiss', nodeId: 'help' }]);
  });

  it('as a dialog, is closed by a click outside, and blocks the board', async () => {
    const { intents } = await mount(
      show({
        id: 'confirm',
        kind: 'overlay',
        style: 'dialog',
        title: 'Withdraw?',
        children: [action('Yes')],
      }),
    );
    // The cell is behind the backdrop.
    await userEvent.click(page.getByTestId('stage'), { position: { x: 60, y: 60 } });
    press('Yes');
    expect(intents).toEqual([
      { type: 'dismiss', nodeId: 'confirm' },
      { type: 'activate', nodeId: 'Yes' },
    ]);
  });

  it('scrolls content that does not fit, without telling the game', async () => {
    const children = Array.from({ length: 20 }, (_item, index) => action(`Item ${String(index)}`));
    const { intents } = await mount(
      show({ id: 'list', kind: 'overlay', style: 'drawer', title: 'List', children }),
    );
    expect(button('Item 0').query()).not.toBeNull();
    expect(button('Item 19').query()).toBeNull();
    for (let step = 0; step < 20; step++) press('Show later');
    await expect.element(button('Item 19')).toBeInTheDocument();
    expect(button('Item 0').query()).toBeNull();
    expect(intents).toEqual([]);
  });

  it('shows a table with rows that scroll', async () => {
    await mount(
      show({
        id: 'results',
        kind: 'overlay',
        style: 'drawer',
        title: 'Results',
        children: [
          {
            id: 'scores',
            kind: 'table',
            columns: [{ title: 'Battle' }, { title: 'Winner' }, { title: 'Points' }],
            rows: Array.from({ length: 8 }, (_item, index) => ({
              cells: [String(index + 1), index % 2 ? 'Ana' : 'Boris', '6'],
            })),
            maxRows: 4,
          },
        ],
      }),
    );
    await expect.element(page.getByText('Rows 1–4 of 8')).toBeInTheDocument();
    press('Show later');
    await expect.element(page.getByText('Rows 4–7 of 8')).toBeInTheDocument();
  });
});
