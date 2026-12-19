import { createSession } from '@boardgame-studio/core-engine';
import { describe, expect, it } from 'vitest';
import swap, { HAND_SIZE, type Event } from '../src/swap/index.js';

const players = ['ana', 'boris', 'ceca', 'dejan'];

function play(seed: string) {
  const match = createSession(swap, { players, seed });
  while (match.result === null) {
    const [playerId = ''] = match.activePlayers;
    const [command] = match.getAvailableActions(playerId);
    if (!command) throw new Error(`${playerId} has nothing to do.`);
    const submitted = match.submit(playerId, command);
    if (!submitted.ok) throw new Error(submitted.error.message);
  }
  return match;
}

describe('Swap', () => {
  it('deals secret hands, and lets all players pass at the same time', () => {
    const match = createSession(swap, { players, seed: 'deal' });
    expect(match.activePlayers).toEqual(players);
    const ana = match.getPlayerView('ana');
    expect(ana.hand).toHaveLength(HAND_SIZE);
    expect(ana.hand).not.toEqual(match.getPlayerView('boris').hand);
    expect(ana.handSizes).toEqual({ ana: 3, boris: 3, ceca: 3, dejan: 3 });
  });

  it('shows a passed card only to the two players', () => {
    const match = createSession(swap, { players, seed: 'pass' });
    const passed: Record<string, number> = {};
    let events: readonly Event[] = [];
    for (const playerId of players) {
      const [card = 0] = match.getPlayerView(playerId).hand;
      passed[playerId] = card;
      const submitted = match.submit(playerId, { type: 'PASS_CARD', card });
      if (submitted.ok) events = submitted.events;
    }
    expect(match.getPlayerView('boris').hand).toContain(passed.ana);
    expect(match.getPlayerEvents(events, 'ceca')).toContainEqual({
      type: 'CARD_PASSED',
      from: 'ana',
      to: 'boris',
      card: null,
    });
    expect(match.getPlayerEvents(events, 'boris')).toContainEqual({
      type: 'CARD_PASSED',
      from: 'ana',
      to: 'boris',
      card: passed.ana,
    });
    expect(match.activePlayers).toEqual(['ana']);
  });

  it('ends when the hands are empty, and the highest score wins', () => {
    const match = play('end');
    expect(match.revision).toBe(players.length * (HAND_SIZE + 1));
    const { scores } = match.getPlayerView('ana');
    const best = Math.max(...Object.values(scores));
    expect(match.result?.winners).toEqual(players.filter((id) => scores[id] === best));
  });

  it('refuses a card that is not in the hand', () => {
    const match = createSession(swap, { players, seed: 'refuse' });
    const submitted = match.submit('ana', { type: 'PLAY_CARD', card: 99 });
    expect(submitted).toMatchObject({ ok: false, error: { code: 'NOT_IN_HAND' } });
  });
});
