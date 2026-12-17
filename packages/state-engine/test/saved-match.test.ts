import { accept } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import packageJson from '../package.json' with { type: 'json' };
import { createSession, ENGINE_VERSION, restoreSession, type SavedMatch } from '../src/index.js';
import { treasure } from './treasure-game.js';

const DIG = { type: 'DIG' };
type Session = ReturnType<typeof start>;

const start = () =>
  createSession(treasure, {
    players: ['ana', 'boris', 'ceca'],
    seed: 'saved',
    options: { target: 30 },
    gameCommit: 'abc123',
  });

function dig(session: Session, times: number) {
  return Array.from({ length: times }, (_item, index) =>
    session.submit(session.activePlayers[0] ?? '', DIG, {
      commandId: `${session.revision}-${index}`,
    }),
  );
}

/** Saves the match to text and reads it again, as a file would. */
const save = (session: Session) => JSON.parse(JSON.stringify(session.save())) as SavedMatch;

describe('saving', () => {
  it('includes everything that is needed to continue', () => {
    const session = start();
    dig(session, 2);
    expect(save(session)).toEqual({
      format: 'boardgame-studio/match',
      formatVersion: 1,
      engineVersion: ENGINE_VERSION,
      game: { id: 'treasure', version: 3, commit: 'abc123' },
      players: ['ana', 'boris', 'ceca'],
      seed: 'saved',
      options: { target: 30 },
      allowUndo: false,
      revision: 2,
      state: session.state,
      random: expect.any(Array) as unknown,
      history: session.history,
    });
  });

  it('names the version of the engine', () => {
    expect(ENGINE_VERSION).toBe(packageJson.version);
  });
});

describe('restoring', () => {
  it('continues in the same way as the original match', () => {
    const original = start();
    dig(original, 3);
    const restored = restoreSession(treasure, save(original));
    expect(restored.revision).toBe(3);
    expect(restored.state).toEqual(original.state);
    expect(restored.activePlayers).toEqual(original.activePlayers);
    expect(dig(restored, 4)).toEqual(dig(original, 4));
    expect(save(restored)).toEqual(save(original));
  });

  it('works before the first command and after the last one', () => {
    expect(save(restoreSession(treasure, save(start())))).toEqual(save(start()));
    const finished = start();
    while (finished.status === 'active') dig(finished, 1);
    const restored = restoreSession(treasure, save(finished));
    expect(restored.status).toBe('finished');
    expect(restored.result).toEqual(finished.result);
  });

  it('still recognizes repeated command IDs', () => {
    const session = start();
    const playerId = session.activePlayers[0] ?? '';
    const first = session.submit(playerId, DIG, { commandId: 'a' });
    const restored = restoreSession(treasure, save(session));
    expect(restored.submit(playerId, DIG, { commandId: 'a' })).toEqual(first);
    expect(restored.revision).toBe(1);
  });

  it('does not keep a connection to the given data', () => {
    const data = save(start());
    const restored = restoreSession(treasure, data);
    (data.players as string[]).pop();
    (data.state as { target: number }).target = 1;
    expect(restored.players).toHaveLength(3);
    expect(restored.state.target).toBe(30);
  });
});

describe('restoring refuses', () => {
  const session = start();
  dig(session, 2);
  const valid = save(session);

  it.each<[string, unknown, string, RegExp]>([
    ['data of another kind', { hello: 1 }, 'INVALID_SAVED_MATCH', /not a saved match/],
    ['nothing', null, 'INVALID_SAVED_MATCH', /not a saved match/],
    ['a newer format', { ...valid, formatVersion: 2 }, 'INCOMPATIBLE_FORMAT', /version 2/],
    ['a missing field', { ...valid, seed: undefined }, 'INVALID_SAVED_MATCH', /seed/],
    ['a wrong field', { ...valid, random: [0, 0, 0, 0] }, 'INVALID_SAVED_MATCH', /random/],
    [
      'an undo to the future',
      { ...valid, revision: 3, history: [...valid.history, { kind: 'undo', revision: 3, to: 2 }] },
      'INVALID_SAVED_MATCH',
      /cannot undo to revision 2/,
    ],
    ['a gap in the history', { ...valid, revision: 5 }, 'INVALID_SAVED_MATCH', /history/],
    [
      'another game',
      { ...valid, game: { id: 'chess', version: 3 } },
      'WRONG_GAME',
      /"chess", not of "treasure"/,
    ],
    [
      'another version of the rules',
      { ...valid, game: { id: 'treasure', version: 2 } },
      'INCOMPATIBLE_GAME_VERSION',
      /needs version 2 .* this is version 3/,
    ],
  ])('%s', (_name, data, code, message) => {
    const error = expect.objectContaining({
      code,
      message: expect.stringMatching(message) as string,
    }) as Error;
    expect(() => restoreSession(treasure, data)).toThrow(error);
  });
});

it('reports state that cannot be saved as soon as a game returns it', () => {
  const session = createSession(
    {
      ...treasure,
      transition: (state) =>
        accept({ ...state, scores: new Map() as unknown as typeof state.scores }),
    },
    { players: ['ana', 'boris'], seed: 'x' },
  );
  expect(() => session.submit(session.activePlayers[0] ?? '', DIG)).toThrow(
    /"state.scores" is not plain JSON data/,
  );
});
