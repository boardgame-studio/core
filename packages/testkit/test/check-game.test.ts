import { accept, z, type CommandContext } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import { checkGame } from '../src/index.js';
import { privacy, secretGame, type Command, type State, type View } from './secret-game.js';

type Change = Partial<typeof secretGame>;

describe('checkGame', () => {
  it('accepts a game that keeps the rules', () => {
    checkGame(secretGame, { ...privacy, invariants: { fine: () => true } });
    checkGame(secretGame);
  });

  it.each<[string, () => Change, RegExp]>([
    [
      'a schema that accepts anything',
      () => ({ commandSchema: z.any() }),
      /schema of "secret-game" accepts null/,
    ],
    [
      'a listed command that the rules refuse',
      () => ({ getAvailableActions: () => [{ type: 'PLAY', card: 'pink' }] }),
      /lists \{"type":"PLAY","card":"pink"\} for ana, but the game refuses it with NOT_IN_HAND/,
    ],
    [
      'a legal command that is not listed',
      () => ({
        getAvailableActions: (view: View, playerId: string) =>
          (secretGame.getAvailableActions?.(view, playerId) ?? []).slice(0, 1),
      }),
      /accept \{"type":"PLAY","card":"\w+"\} from \w+, but "getAvailableActions" does not list it/,
    ],
    [
      'an error in the code for an illegal move',
      () => ({
        transition: (state: State, command: Command, context: CommandContext) => {
          const result = secretGame.transition(state, command, context);
          if (!result.ok) throw new Error('Oops.');
          return result;
        },
      }),
      /The rules threw an error for .* Error: Oops\./,
    ],
    [
      'a change of the received state',
      () => ({
        transition: (state: State, command: Command, context: CommandContext) => {
          (state.table as string[]).push(command.card);
          return secretGame.transition(state, command, context);
        },
      }),
      /must not change the state that they receive/,
    ],
    [
      'memory outside the state',
      () => {
        let calls = 0;
        return {
          transition: (state: State, command: Command, context: CommandContext) => {
            const result = secretGame.transition(state, command, context);
            return result.ok ? accept({ ...result.state, bonus: calls++ }, result.events) : result;
          },
        };
      },
      /gave another match. The first difference is in "match.state.bonus"/,
    ],
    [
      'a view that JSON cannot hold',
      () => ({
        getPlayerView: (state: State, playerId: string) => ({
          ...secretGame.getPlayerView(state, playerId),
          table: undefined as never,
        }),
      }),
      /ana receives a value that is not plain JSON data at "\.view\.table"/,
    ],
    ['a match that does not end', () => ({ getGameResult: () => null }), /no commands|did not end/],
  ])('finds %s', (_name, change, message) => {
    expect(() => {
      checkGame({ ...secretGame, ...change() });
    }).toThrow(message);
  });

  it('includes invariants and privacy', () => {
    expect(() => {
      checkGame(secretGame, { invariants: { wrong: () => false } });
    }).toThrow(/wrong/);
    const leaky = { ...secretGame, getPlayerView: (state: State) => state as unknown as View };
    expect(() => {
      checkGame(leaky, privacy);
    }).toThrow(/secret/);
  });
});
