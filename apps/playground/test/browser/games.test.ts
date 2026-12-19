import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { gameNames, loadGame } from '../../src/games.js';
import { openTable, type TableOptions } from '../../src/table.js';

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };

async function open(name: string, size: typeof DESKTOP, options: Partial<TableOptions> = {}) {
  await page.viewport(size.width, size.height);
  const stage = document.createElement('div');
  stage.style.cssText = 'position: fixed; inset: 0';
  document.body.append(stage);
  const errors: unknown[] = [];
  const game = await loadGame(name);
  const table = await openTable(stage, game, {
    people: 1,
    playerCount: game.rules.players.min,
    seed: name,
    animationSpeed: 50,
    agentDelay: 0,
    onError: (error) => errors.push(error),
    ...options,
  });
  onTestFinished(async () => {
    await table.close();
    stage.remove();
  });
  return { ...table, stage, errors };
}

/** Plays like a person who clicks anything that looks usable, until the match is over. */
async function playToTheEnd({ runtime, stage, errors }: Awaited<ReturnType<typeof open>>) {
  const canvas = stage.querySelector('canvas');
  if (!canvas) throw new Error('There is no canvas.');
  const { session } = runtime;
  let clicks = 0;
  // A simple generator, so that each run clicks the same places.
  let random = 1;
  while (!session.result) {
    if (errors.length > 0) throw errors[0];
    const buttons = [...stage.querySelectorAll<HTMLElement>('button:not([aria-disabled])')].filter(
      (button) => button.closest('[hidden]') === null,
    );
    // In the pass of Hearts, a marked card would be unmarked again.
    const usable = buttons.filter((button) => button.getAttribute('aria-pressed') !== 'true');
    const isOurTurn = session.activePlayers.includes(runtime.viewer) || runtime.nextViewer !== null;
    random = (random * 48271) % 2147483647;
    const button =
      usable.find(({ dataset }) => dataset.node === 'pass') ?? usable[random % usable.length];
    if (!isOurTurn || !button) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      continue;
    }
    if (++clicks > 1000) throw new Error('The match does not end.');
    // The cover between two people is a button of the page, and not of the picture.
    if (button.dataset.node === undefined) {
      clicks--;
      await userEvent.click(button);
      continue;
    }
    const { x, y, width, height } = button.getBoundingClientRect();
    // A card of the hand covers the right side of the card before it.
    await userEvent.click(page.elementLocator(canvas), {
      position: { x: x + Math.min(width / 2, 12), y: y + height / 2 },
    });
  }
  return clicks;
}

describe('the reference games', () => {
  it('are all on the page', () => {
    expect(gameNames).toEqual([
      'gem-rivals',
      'hearts',
      'ne-ljuti-se-covece',
      'oware',
      'tablic',
      'three-fronts',
      'tic-tac-toe',
    ]);
  });

  it('play Tic-tac-toe with two people', { timeout: 60_000 }, async () => {
    const table = await open('tic-tac-toe', DESKTOP, { people: 2 });
    const clicks = await playToTheEnd(table);
    expect(clicks).toBe(table.runtime.session.revision);
    await expect.element(page.getByText(/wins|Nobody|share/)).toBeInTheDocument();
  });

  it('play Oware against the computer on a phone', { timeout: 120_000 }, async () => {
    const table = await open('oware', PHONE);
    await playToTheEnd(table);
    expect(table.errors).toEqual([]);
  });

  it('play Ne ljuti se čoveče on a phone', { timeout: 120_000 }, async () => {
    const table = await open('ne-ljuti-se-covece', PHONE);
    await playToTheEnd(table);
    expect(table.errors).toEqual([]);
  });

  it('play Tablić with one person and three agents on a phone', { timeout: 120_000 }, async () => {
    const table = await open('tablic', PHONE, { playerCount: 4, options: { target: 1 } });
    const clicks = await playToTheEnd(table);
    // Every player has twelve cards in a deal.
    expect(clicks).toBeGreaterThanOrEqual(12);
    expect(table.errors).toEqual([]);
  });

  it('play Hearts with one person and three agents', { timeout: 120_000 }, async () => {
    const table = await open('hearts', DESKTOP, { options: { target: 1 } });
    const clicks = await playToTheEnd(table);
    // Three cards and the button to pass them, and then thirteen cards.
    expect(clicks).toBeGreaterThanOrEqual(17);
    expect(table.errors).toEqual([]);
  });
});
