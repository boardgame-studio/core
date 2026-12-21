import { accept, addScore } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { createSession, ENGINE_VERSION, replayMatch, type SavedMatch } from '../src/index.js';
import { treasure } from './treasure-game.js';

function playMatch() {
  const session = createSession(treasure, {
    players: ['ana', 'boris'],
    seed: 'replay',
    options: { target: 25 },
  });
  const states = [session.state];
  while (session.status === 'active') {
    session.submit(session.activePlayers[0] ?? '', { type: 'DIG' });
    states.push(session.state);
  }
  return { session, states, saved: JSON.parse(JSON.stringify(session.save())) as SavedMatch };
}

describe('a replay', () => {
  it('is identical to the original match at every revision', () => {
    const { session, states, saved } = playMatch();
    const replay = replayMatch(treasure, saved);
    expect(replay.difference).toBeNull();
    expect(replay.warnings).toEqual([]);
    expect(replay.steps.map(({ state }) => state)).toEqual(states);
    expect(replay.steps[0]?.entry).toBeNull();
    expect(replay.steps[3]?.entry).toEqual(session.history[2]);
    expect(replay.steps.at(-1)).toMatchObject({ result: session.result, activePlayers: [] });
  });

  it('needs the saved state only for the comparison', () => {
    const { saved, states } = playMatch();
    const replay = replayMatch(treasure, { ...saved, state: { ...states.at(-1), target: 7 } });
    expect(replay.difference).toEqual({
      revision: saved.revision,
      path: 'state.target',
      expected: 7,
      actual: 25,
    });
    expect(replay.steps).toHaveLength(states.length);
  });

  it('reports different random numbers at the end', () => {
    const { saved } = playMatch();
    const replay = replayMatch(treasure, { ...saved, random: [1, 2, 3, 4] });
    expect(replay.difference).toMatchObject({ path: 'random[0]', expected: 1 });
  });

  it('warns about other versions', () => {
    const { saved } = playMatch();
    const replay = replayMatch({ ...treasure, version: 4 }, { ...saved, engineVersion: '9.9.9' });
    expect(replay.difference).toBeNull();
    expect(replay.warnings).toEqual([
      'The match was played with version 3 of the game, but this is version 4.',
      `The match was played with version 9.9.9 of the engine, but this is version ${ENGINE_VERSION}.`,
    ]);
  });
});

describe('a replay with changed rules', () => {
  it('reports the first event that differs', () => {
    const { saved } = playMatch();
    let moves = 0;
    const changed = {
      ...treasure,
      transition: ((state, command, context) => {
        moves++;
        if (moves < 3) return treasure.transition(state, command, context);
        const { playerId } = context;
        return accept({ ...state, scores: addScore(state.scores, playerId, 99) }, [
          { type: 'DUG', playerId, found: 99 },
        ]);
      }) satisfies typeof treasure.transition,
    };
    const replay = replayMatch(changed, saved);
    expect(replay.difference).toMatchObject({
      revision: 3,
      path: 'events[0].found',
      actual: 99,
    });
    expect(replay.steps).toHaveLength(4);
  });

  it('reports a command that is refused now', () => {
    const { saved } = playMatch();
    const history = saved.history.map((entry, index) =>
      index === 1 ? { ...entry, command: { type: 'GIVE', to: 'zoran', amount: 1 } } : entry,
    );
    const replay = replayMatch(treasure, { ...saved, history });
    expect(replay.difference).toEqual({
      revision: 2,
      path: 'command',
      expected: 'accepted',
      actual: 'INVALID_RECEIVER: Choose another player.',
    });
    expect(replay.steps).toHaveLength(2);
  });

  it('reports a game that fails', () => {
    const { saved } = playMatch();
    const broken = {
      ...treasure,
      transition: () => {
        throw new Error('Oops');
      },
    };
    expect(replayMatch(broken, saved).difference).toMatchObject({
      revision: 1,
      actual: expect.stringContaining('Oops') as string,
    });
  });
});
