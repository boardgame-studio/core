import marks, { type Command } from '@boardgame-studio/core-test-games/marks';
import swap from '@boardgame-studio/core-test-games/swap';
import { replayMatch } from '@boardgame-studio/runtime-headless';
import { defineBots, findBots, type BotEntry } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  planMatch,
  replayBatchMatch,
  runBatch,
  type BatchOptions,
  type Experiment,
  type MatchRecord,
} from '../src/index.js';

const none: ReadonlyMap<string, BotEntry> = new Map();
const first: BotEntry = {
  id: 'first',
  name: 'First',
  bot: { chooseCommand: ({ actions }) => actions[0] as Command },
};
/** Throws at its third move. */
const broken: BotEntry = {
  id: 'broken',
  name: 'Broken',
  bot: {
    chooseCommand: ({ actions }) => {
      if (actions.length <= 5) throw new Error('no idea');
      return actions[0] as Command;
    },
  },
};
/** Always takes the first cell, which the game refuses the second time. */
const illegal: BotEntry = {
  id: 'illegal',
  name: 'Illegal',
  bot: { chooseCommand: () => ({ type: 'PLACE_MARK', cell: 0 }) as Command },
};
const bots = findBots({ default: defineBots([first, broken, illegal]) });
const experiment: Experiment = { seed: 'night', matches: 20, bots: ['Random', 'Random'] };

async function play(changes: Partial<Experiment> = {}, range?: BatchOptions) {
  const records: MatchRecord[] = [];
  for await (const record of runBatch({ game: marks, bots }, { ...experiment, ...changes }, range))
    records.push(record);
  return records;
}

describe('planMatch', () => {
  it('gives each match a seed of its own, from the seed of the experiment', () => {
    const seeds = Array.from({ length: 20 }, (_item, index) => planMatch(experiment, index).seed);
    expect(new Set(seeds).size).toBe(20);
    expect(seeds[12]).toBe('night#12');
  });

  it('keeps the seats, or moves each bot one seat on after every match', () => {
    const seatsOf = (rotateSeats: boolean) =>
      [0, 1, 2, 3].map((index) =>
        planMatch({ ...experiment, bots: ['a', 'b', 'c'], rotateSeats }, index)
          .seats.map(({ bot }) => bot)
          .join(''),
      );
    expect(seatsOf(false)).toEqual(['abc', 'abc', 'abc', 'abc']);
    expect(seatsOf(true)).toEqual(['abc', 'cab', 'bca', 'abc']);
  });

  it('tells two seats with the same bot apart', () => {
    expect(planMatch({ ...experiment, rotateSeats: true }, 1).seats).toEqual([
      { playerId: 'p1', bot: 'Random', entry: 1 },
      { playerId: 'p2', bot: 'Random', entry: 0 },
    ]);
  });

  it.each([-1, 20, 1.5])('has no match %s', (index) => {
    expect(() => planMatch(experiment, index)).toThrow(/has no match/);
  });
});

describe('runBatch', () => {
  it('plays every match to its end', async () => {
    const records = await play();
    expect(records.map(({ index }) => index)).toEqual([...Array(20).keys()]);
    for (const { result, failure, commands } of records) {
      expect(failure).toBeNull();
      expect(result).not.toBeNull();
      expect(commands).toBeGreaterThanOrEqual(5);
    }
    expect(new Set(records.map(({ result }) => result?.winners[0])).size).toBeGreaterThan(1);
  });

  it('plays a game with secrets, where players act at the same time', async () => {
    const records: MatchRecord[] = [];
    const three = { ...experiment, matches: 3, bots: ['Random', 'Random', 'Random'] };
    for await (const record of runBatch({ game: swap, bots: none }, three)) records.push(record);
    for (const { commands, result, failure } of records) {
      // Each of the three players passes one card and plays three.
      expect({ commands, failure }).toEqual({ commands: 12, failure: null });
      expect(result?.winners.length).toBeGreaterThan(0);
    }
  });

  it('gives the same records again, whole or in parts, and as plain data', async () => {
    const whole = await play();
    expect(await play()).toEqual(whole);
    const parts = [
      ...(await play({}, { count: 7 })),
      ...(await play({}, { from: 7, count: 6 })),
      ...(await play({}, { from: 13 })),
    ];
    expect(parts).toEqual(whole);
    expect(JSON.parse(JSON.stringify(whole))).toEqual(whole);
  });

  it('lets a bot win from each seat when the seats rotate', async () => {
    // Against itself, "first" always wins from the first seat.
    const records = await play({ matches: 4, bots: ['first', 'first'], rotateSeats: true });
    expect(records.map(({ result }) => result?.winners)).toEqual(Array(4).fill(['p1']));
    expect(records.map(({ seats }) => seats[0]?.entry)).toEqual([0, 1, 0, 1]);
  });

  it('says when a match reached the limit of commands', async () => {
    expect(await play({ matches: 1, maxCommands: 3 })).toMatchObject([
      { commands: 3, result: null, failure: null },
    ]);
  });

  it('says at each turn how far the match is', async () => {
    const turns: string[] = [];
    const onTurn = (index: number, commands: number) => turns.push(`${index}:${commands}`);
    await play({ matches: 2, maxCommands: 3 }, { onTurn });
    expect(turns).toEqual(['0:0', '0:1', '0:2', '1:0', '1:1', '1:2']);
  });

  it('records a match that breaks, and goes on', async () => {
    const records = await play({ matches: 2, bots: ['broken', 'first'], rotateSeats: true });
    expect(records).toMatchObject([
      { commands: 4, result: null, failure: { code: 'BOT_FAILED', message: 'no idea' } },
      { commands: 5, result: null, failure: { code: 'BOT_FAILED' } },
    ]);
    expect(await play({ matches: 1, bots: ['illegal', 'first'] })).toMatchObject([
      { commands: 2, result: null, failure: { code: 'COMMAND_REFUSED' } },
    ]);
  });

  it.each<[string, Partial<Experiment>, BatchOptions | undefined, RegExp]>([
    ['an unknown bot', { bots: ['Random', 'expert'] }, undefined, /no bot "expert".*"first"/],
    ['a wrong number of players', { bots: ['Random'] }, undefined, /needs 2 players/],
    ['options that do not fit', { options: { size: 4 } }, undefined, /options do not fit/],
    ['no matches', { matches: 0 }, undefined, /number of matches from 1/],
    ['a wrong limit', { maxCommands: -1 }, undefined, /number of commands from 0/],
    ['a range outside', {}, { from: 15, count: 6 }, /no 6 from 15/],
    ['a range from outside', {}, { from: 21 }, /Expected a range from 0/],
  ])('refuses %s', async (_name, changes, range, message) => {
    await expect(play(changes, range)).rejects.toThrow(message);
  });
});

describe('replayBatchMatch', () => {
  it('gives the same match again, as a replay', async () => {
    const [record] = await play({}, { from: 12, count: 1 });
    const session = await replayBatchMatch({ game: marks, bots }, experiment, 12);
    expect(session.result).toEqual(record?.result);
    expect(session.revision).toBe(record?.commands);
    const saved: unknown = JSON.parse(JSON.stringify(session.save()));
    expect(replayMatch(marks, saved).difference).toBeNull();
  });

  it('gives a broken match up to the last command that worked', async () => {
    const setup = { ...experiment, bots: ['broken', 'first'] };
    const session = await replayBatchMatch({ game: marks, bots }, setup, 0);
    expect(session.revision).toBe(4);
    expect(replayMatch(marks, session.save()).difference).toBeNull();
  });

  it('gives the start of a match when the limit is lower than in the run', async () => {
    const whole = await replayBatchMatch({ game: marks, bots }, experiment, 3);
    const start = await replayBatchMatch(
      { game: marks, bots },
      { ...experiment, maxCommands: 2 },
      3,
    );
    expect(start.revision).toBe(2);
    expect(start.history).toEqual(whole.history.slice(0, 2));
  });

  it('counts the last command when the rules break after it', async () => {
    const game = {
      ...marks,
      getPlayerView: (...args: Parameters<typeof marks.getPlayerView>) => {
        const view = marks.getPlayerView(...args);
        if (view.board.filter(Boolean).length === 3) throw new Error('lost the board');
        return view;
      },
    };
    const records: MatchRecord[] = [];
    for await (const record of runBatch({ game, bots }, { ...experiment, matches: 1 }))
      records.push(record);
    expect(records).toMatchObject([{ commands: 3, failure: { code: 'GAME_CODE_FAILED' } }]);
    expect((await replayBatchMatch({ game, bots }, experiment, 0)).revision).toBe(3);
  });

  it('says why a match could not start', async () => {
    const game = {
      ...marks,
      setup: () => {
        throw new Error('no board');
      },
    };
    const records: MatchRecord[] = [];
    for await (const record of runBatch({ game, bots }, { ...experiment, matches: 1 }))
      records.push(record);
    expect(records).toMatchObject([{ commands: 0, failure: { code: 'GAME_CODE_FAILED' } }]);
    await expect(replayBatchMatch({ game, bots }, experiment, 0)).rejects.toThrow(/no board/);
  });
});
