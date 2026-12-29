import { createTestMatch } from '@boardgame-studio/core-testkit';
import { checkPhone, checkRenderer, startRenderer } from '@boardgame-studio/renderer-testkit';
import game, { type Command, type Event, type State } from 'my-game/rules';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import renderer from '../src/index.js';

const NAMES = { ana: 'Ana', boris: 'Boris' };
const die = (value: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text y="8">${String(value)}</text></svg>`)}`;
const ASSETS = Object.fromEntries(
  [1, 2, 3, 4, 5, 6].map((value) => [`die-${String(value)}`, die(value)]),
);

const newMatch = () => createTestMatch(game, { seed: 'renderer', options: { target: 20 } });

/** What one player sees now, as the Studio sends it to the renderer. */
function updateOf(
  match: ReturnType<typeof newMatch>,
  playerId: string,
  events: readonly Event[] = [],
) {
  return {
    playerId,
    view: match.view(playerId),
    actions: match.session.getAvailableActions(playerId) as Command[],
    activePlayers: match.session.activePlayers,
    result: match.session.result,
    names: NAMES,
    events,
  };
}

async function start(match: ReturnType<typeof newMatch>, playerId: string) {
  const harness = await startRenderer<State, Command, Event>(renderer, {
    label: 'My game',
    assets: ASSETS,
    animationSpeed: 1000,
  });
  onTestFinished(() => harness.stop());
  await harness.update(updateOf(match, playerId));
  return harness;
}

describe('the HTML client', () => {
  it('passes the checks of the protocol', async () => {
    const match = newMatch();
    await checkRenderer(renderer, [updateOf(match, 'ana'), updateOf(match, 'boris')], {
      assets: ASSETS,
      animationSpeed: 1000,
    });
  });

  it('fits a phone, where everything can be reached by scrolling', async () => {
    await page.viewport(360, 640);
    const match = newMatch();
    await checkPhone(renderer, [updateOf(match, 'ana'), updateOf(match, 'boris')], {
      assets: ASSETS,
    });
  });

  it('rolls the die with its button, and keeps the points with the other one', async () => {
    const match = newMatch();
    const harness = await start(match, 'ana');
    await expect.element(page.getByText('Your turn, Ana.')).toBeInTheDocument();
    await expect.element(page.getByRole('button', { name: 'Keep 0' })).toBeDisabled();
    const rolled = harness.nextCommand();
    await page.getByRole('button', { name: 'Roll' }).click();
    expect(await rolled).toEqual({ type: 'ROLL' });
  });

  it('plays a whole match with the buttons', { timeout: 60_000 }, async () => {
    const match = newMatch();
    const harness = await start(match, 'ana');
    for (let turn = 0; turn < 500 && match.session.result === null; turn++) {
      const [playerId = 'ana'] = match.session.activePlayers;
      await harness.update(updateOf(match, playerId));
      const canKeep = match.session
        .getAvailableActions(playerId)
        .some(({ type }) => type === 'HOLD');
      const sent = harness.nextCommand();
      await page.getByRole('button', { name: canKeep ? /^Keep/ : 'Roll' }).click();
      const command = await sent;
      const before = match.events.length;
      match.send(playerId, command);
      await harness.update(updateOf(match, playerId, match.events.slice(before)));
    }
    expect(match.session.result).not.toBeNull();
    // The announcer may say the same words, so the test reads the status line itself.
    await expect
      .poll(() => document.querySelector('.pig-status')?.textContent)
      .toMatch(/\bwins?\b/);
    expect(harness.errors).toEqual([]);
  });
});
