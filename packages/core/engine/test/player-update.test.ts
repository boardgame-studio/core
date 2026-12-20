import { PlatformError } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { createSession, getEntryEvents, getPlayerUpdate, replayMatch } from '../src/index.js';
import { treasure } from './treasure-game.js';

const setup = { players: ['ana', 'boris', 'ceca'], seed: 'updates' };

/** A session after the first player has dug, with the events of that change. */
function afterDigging() {
  const session = createSession(treasure, { ...setup, allowUndo: true });
  const [digger = ''] = session.activePlayers;
  const result = session.submit(digger, { type: 'DIG' });
  if (!result.ok) throw new Error(result.error.message);
  return { session, digger, events: result.events };
}

describe('getPlayerUpdate', () => {
  it('gives the view, the commands and the events of one player', () => {
    const session = createSession(treasure, setup);
    const [active = ''] = session.activePlayers;
    const update = session.getPlayerUpdate(active, [], { names: { ana: 'Ana' }, remainingMs: 5 });
    expect(update).toEqual({
      type: 'update',
      playerId: active,
      revision: 0,
      view: { score: 0, current: active },
      actions: [{ type: 'DIG' }],
      events: [],
      activePlayers: [active],
      result: null,
      names: { ana: 'Ana' },
      remainingMs: 5,
      commandId: null,
    });
  });

  it('gives each player only their version of the events', () => {
    const { session, digger, events } = afterDigging();
    const other = setup.players.find((id) => id !== digger) ?? '';
    const [own] = session.getPlayerUpdate(digger, events).events;
    const [seen] = session.getPlayerUpdate(other, events).events;
    expect(own).toMatchObject({ type: 'DUG', playerId: digger });
    expect(own).toHaveProperty('found');
    expect(seen).toEqual({ type: 'DUG', playerId: digger });
  });

  it('lists no commands for a player who is not active, or who does not act on this screen', () => {
    const session = createSession(treasure, setup);
    const [active = ''] = session.activePlayers;
    const waiting = setup.players.find((id) => id !== active) ?? '';
    expect(session.getPlayerUpdate(waiting).actions).toEqual([]);
    expect(session.getPlayerUpdate(active, [], { canAct: false }).actions).toEqual([]);
  });

  it('gives the same update from a session and from a replay step', () => {
    const { session, digger, events } = afterDigging();
    const { steps } = replayMatch(treasure, session.save());
    const step = steps[1];
    if (!step) throw new Error('The replay has no step 1.');
    const replayed = getPlayerUpdate(
      treasure,
      { ...step, revision: 1, events: getEntryEvents(step.entry) },
      digger,
    );
    expect(replayed).toEqual(session.getPlayerUpdate(digger, events));
  });

  it('refuses a player who does not take part in the match', () => {
    const session = createSession(treasure, setup);
    expect(() => session.getPlayerUpdate('dejan')).toThrow(PlatformError);
  });
});

describe('getEntryEvents', () => {
  it('has no events at the start of a match or after an undo', () => {
    const { session, events } = afterDigging();
    session.undo();
    const { steps } = replayMatch(treasure, session.save());
    expect(steps.map(({ entry }) => getEntryEvents(entry))).toEqual([[], events, []]);
  });
});
