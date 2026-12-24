import ticTacToe, { type Command, type View } from '@boardgame-studio/core-test-games/marks';
import { randomBot, type Bot, type PlayerChoice } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { createSession, playMatch, replayMatch, runMatch } from '../src/index.js';

const players = ['ana', 'boris'];
const chooseFirst = <Command>({ actions }: PlayerChoice<unknown, Command>) => actions[0] as Command;
const chooseRandom = <Command>({ actions, random }: PlayerChoice<unknown, Command>) =>
  random.pick(actions);

describe('a match that is played by hand', () => {
  it('accepts commands, shows views, and returns the result', () => {
    const match = createSession(ticTacToe, { players, seed: 'by-hand' });
    for (const cell of [0, 3, 1, 4]) {
      match.submit(match.activePlayers[0] ?? '', { type: 'PLACE_MARK', cell });
    }
    expect(match.getPlayerView('boris')).toMatchObject({ activePlayer: 'ana' });
    match.submit('ana', { type: 'PLACE_MARK', cell: 2 });
    expect(match.result).toEqual({ winners: ['ana'] });
  });
});

describe('runMatch', () => {
  it('plays Marks to the end', () => {
    const match = runMatch(ticTacToe, { players, seed: 'run', choose: chooseFirst });
    // Always taking the first free cell gives ana the diagonal 2, 4, 6.
    expect(match.result).toEqual({ winners: ['ana'] });
    expect(match.getPlayerView('ana').winningLine).toEqual([2, 4, 6]);
    expect(match.revision).toBe(7);
  });

  it('gives the same match for the same seed, and a replay confirms it', () => {
    const run = (seed: string) => runMatch(ticTacToe, { players, seed, choose: chooseRandom });
    const match = run('same');
    expect(run('same').history).toEqual(match.history);
    expect(replayMatch(ticTacToe, match.save()).difference).toBeNull();

    const matches = Array.from({ length: 50 }, (_item, index) => run(`seed-${index}`));
    const winners = new Set(matches.map(({ result }) => result?.winners[0] ?? 'draw'));
    expect(winners).toEqual(new Set(['ana', 'boris', 'draw']));
  });

  it('gives each player only their own view', () => {
    const seen: string[] = [];
    const game = {
      ...ticTacToe,
      getPlayerView: (_state: unknown, playerId: string) => playerId,
      spectators: undefined,
    };
    const actions = [{ type: 'PLACE_MARK', cell: 0 } as const];
    runMatch(
      { ...game, getAvailableActions: () => actions },
      {
        players,
        seed: 'views',
        maxCommands: 1,
        choose: ({ playerId, view, actions: [first] }) => {
          seen.push(playerId, view);
          return first as (typeof actions)[number];
        },
      },
    );
    expect(seen).toEqual(['ana', 'ana']);
  });

  it('stops at the limit', () => {
    const match = runMatch(ticTacToe, {
      players,
      seed: 'limit',
      choose: chooseFirst,
      maxCommands: 3,
    });
    expect(match.revision).toBe(3);
    expect(match.status).toBe('active');
    expect(() =>
      runMatch(ticTacToe, { players, seed: 'x', choose: chooseFirst, maxCommands: NaN }),
    ).toThrow(/number of commands/);
  });

  it('explains which command was refused', () => {
    const choose = () => ({ type: 'PLACE_MARK', cell: 4 }) as const;
    expect(() => runMatch(ticTacToe, { players, seed: 'bad', choose })).toThrow(
      expect.objectContaining({
        code: 'COMMAND_REFUSED',
        message:
          'The game "marks" refused {"type":"PLACE_MARK","cell":4} from "boris" at revision 1, with the seed "bad". CELL_OCCUPIED: This cell is already taken.',
      }),
    );
  });
});

describe('playMatch', () => {
  it('plays Marks with random bots', async () => {
    const play = () => playMatch(ticTacToe, { players, seed: 'bots', bots: () => randomBot });
    const match = await play();
    expect(match.status).toBe('finished');
    expect((await play()).history).toEqual(match.history);
    // The same choices give the same match, whether or not the players can wait.
    const choose = (choice: PlayerChoice<View, Command>) => randomBot.chooseCommand(choice);
    expect(runMatch(ticTacToe, { players, seed: 'bots', choose }).history).toEqual(match.history);
  });

  it('waits for bots, and gives each player their own bot', async () => {
    const seen: PlayerChoice<View, Command>[] = [];
    const slow: Bot<View, Command> = {
      chooseCommand: async (choice) => {
        await Promise.resolve();
        seen.push(choice);
        return chooseFirst(choice);
      },
    };
    const bots = (playerId: string) => (playerId === 'ana' ? slow : randomBot);
    const match = await playMatch(ticTacToe, { players, seed: 'mixed', bots });
    expect(match.status).toBe('finished');
    expect(new Set(seen.map(({ playerId }) => playerId))).toEqual(new Set(['ana']));
    expect(Object.keys(seen[0] ?? {}).sort()).toEqual(['actions', 'playerId', 'random', 'view']);
  });

  it('explains that a random bot needs a list of commands', async () => {
    const unlisted = { ...ticTacToe };
    delete unlisted.getAvailableActions;
    await expect(
      playMatch(unlisted, { players, seed: 'unlisted', bots: () => randomBot }),
    ).rejects.toThrow(/needs a game with "getAvailableActions"/);
  });
});
