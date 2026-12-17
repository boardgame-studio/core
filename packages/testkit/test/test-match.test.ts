import ticTacToe, { type Command } from '@boardgame-studio/example-tic-tac-toe/rules';
import { describe, expect, it } from 'vitest';
import { createTestMatch, findMismatch, MatchAssertionError } from '../src/index.js';

const at = (cell: number): Command => ({ type: 'PLACE_MARK', cell });

function catchError(action: () => unknown): MatchAssertionError {
  try {
    action();
  } catch (error) {
    if (error instanceof MatchAssertionError) return error;
    throw error;
  }
  throw new Error('Expected a failed check.');
}

describe('createTestMatch', () => {
  it('starts with default players and plays commands in turn', () => {
    createTestMatch(ticTacToe)
      .expectActive('ana')
      .expectResult(null)
      .play(at(0), at(3), at(1))
      .expectActive('boris')
      .expectState({ board: ['ana', 'ana', null, 'boris', null, null, null, null, null] })
      .expectEvents([{ type: 'MARK_PLACED', cell: 1 }])
      .expectEvents([{ playerId: 'ana' }], 'boris')
      .expectView('boris', { activePlayer: 'boris' })
      .expectRefused('boris', at(0), 'CELL_OCCUPIED')
      .expectRefused('ana', at(2), 'NOT_ACTIVE')
      .expectRefused('boris', { type: 'RESIGN' }, 'INVALID_COMMAND')
      .expectActions('ana', [])
      .expectActions('boris', [at(8), at(7), at(6), at(5), at(4), at(2)])
      .play(at(4), at(2))
      .expectActive()
      .expectResult({ winners: ['ana'] });
  });

  it('starts from a chosen state', () => {
    const board = ['x', 'x', null, 'y', 'y', null, null, null, null];
    createTestMatch(ticTacToe, {
      players: ['x', 'y'],
      from: (start) => ({ ...start, board }),
    })
      .send('x', at(2))
      .expectResult({ winners: ['x'] });
  });
});

describe('a failed check', () => {
  const start = () => createTestMatch(ticTacToe, { seed: 'fail' }).play(at(4));

  it('names the place, the revision, the last command, and the seed', () => {
    const board = [null, null, null, null, 'boris', null, null, null, null];
    const error = catchError(() => start().expectState({ board }));
    expect(error.message).toBe(
      [
        'Expected "state.board[4]" to be "boris", but it is "ana".',
        'Revision: 1',
        'Last command: {"type":"PLACE_MARK","cell":4} from ana',
        'Seed: fail',
      ].join('\n'),
    );
    expect(error.expected).toEqual({ board });
    expect(error.actual).toMatchObject({ players: ['ana', 'boris'] });
  });

  it.each([
    ['a refused command', () => start().play(at(4)), /refused\. CELL_OCCUPIED/],
    [
      'a move after the end',
      () => start().play(at(0), at(3), at(1), at(5), at(2)),
      /match is over/,
    ],
    ['an accepted command', () => start().expectRefused('boris', at(0), 'NO'), /was accepted/],
    ['another code', () => start().expectRefused('boris', at(4), 'NO'), /NO, but got CELL_OCC/],
    ['a missing event', () => start().expectEvents([]), /"events" to be \[\]/],
    ['a missing action', () => start().expectActions('boris', [at(0)]), /"actions of boris"/],
    ['the wrong player', () => start().expectActive('ana'), /"active players\[0\]" to be "ana"/],
    ['an early result', () => start().expectResult({ winners: [] }), /"result"/],
    ['the wrong view', () => start().expectView('ana', { winningLine: [0] }), /"view of ana.winn/],
  ])('explains %s', (_name, action, message) => {
    expect(catchError(action).message).toMatch(message);
  });

  it('asks for a player when several can act', () => {
    const game = { ...ticTacToe, getActivePlayers: () => ['ana', 'boris'] };
    expect(catchError(() => createTestMatch(game).play(at(0))).message).toMatch(/Several players/);
  });
});

describe('findMismatch', () => {
  it('ignores properties that are not mentioned, but not missing list items', () => {
    expect(findMismatch({ a: [{ b: 1 }] }, { a: [{ b: 1, c: 2 }], d: 3 })).toBeNull();
    expect(findMismatch([1], [1, 2])).toEqual({ path: '', expected: [1], actual: [1, 2] });
    expect(findMismatch({ a: undefined }, { a: 1 })).toMatchObject({ path: '.a' });
    expect(findMismatch({ a: undefined }, {})).toBeNull();
    expect(findMismatch({ toString: undefined }, {})).toBeNull();
    expect(findMismatch([], {})).not.toBeNull();
    expect(findMismatch({}, null)).not.toBeNull();
  });
});
