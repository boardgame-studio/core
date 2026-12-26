import path from 'node:path';
import type { Experiment, MatchRecord } from '@boardgame-studio/runtime-batch';
import { describe, expect, it } from 'vitest';
import { runSimulation, type SimulationOptions } from '../src/simulate/run-simulation.js';

const file = (name: string) => path.join(import.meta.dirname, 'games', name);
const files = { rules: file('marks-rules.ts'), bots: file('marks-bots.ts'), metrics: null };
const experiment: Experiment = { seed: 'night', matches: 60, bots: ['Random', 'Random'] };
const run = (changes: Partial<Experiment> = {}, options: SimulationOptions = {}) =>
  runSimulation(files, { ...experiment, ...changes }, { workers: 3, ...options });
const sum = (counts: readonly number[]) => counts.reduce((all, count) => all + count, 0);
const codesOf = (records: readonly MatchRecord[]) =>
  new Set(records.map(({ failure }) => failure?.code ?? null));

describe('a simulation in workers', { timeout: 30_000 }, () => {
  it('gives the same records with one worker and with several', async () => {
    const one = await run({}, { workers: 1 });
    expect(one.cancelled).toBe(false);
    expect(one.records.map(({ index }) => index)).toEqual([...Array(60).keys()]);
    expect(codesOf(one.records)).toEqual(new Set([null]));
    expect(await run({}, { workers: 4 })).toEqual(one);
  });

  it('reports the progress of each match', async () => {
    const done: number[] = [];
    const seen = new Set<number | null>();
    const states: (readonly number[])[] = [];
    await run(
      {},
      {
        onProgress: (threads, record) => {
          states.push(threads);
          done.push(sum(threads));
          seen.add(record?.index ?? null);
        },
      },
    );
    expect(states[0]).toEqual([0, 0, 0]);
    expect(done).toEqual(Array.from({ length: 61 }, (_item, index) => index));
    expect(seen.size).toBe(61);
  });

  it('has no more threads than matches, and counts for a thread that was replaced', async () => {
    let last: readonly number[] = [];
    const onProgress = (threads: readonly number[]) => (last = threads);
    await run({ matches: 2 }, { onProgress });
    expect(last).toHaveLength(2);
    await run({ matches: 12, bots: ['first', 'exits'] }, { workers: 1, onProgress });
    expect(last).toEqual([12]);
  });

  it('stops a match in an endless loop, records it, and plays the others', async () => {
    const setup = { matches: 12, bots: ['first', 'hangs'] };
    const { records } = await run(setup, { matchTimeout: 400 });
    expect(records).toHaveLength(12);
    expect(codesOf(records)).toEqual(new Set([null, 'MATCH_TIMEOUT']));
    const stopped = records.find(({ failure }) => failure !== null);
    expect(stopped).toMatchObject({
      seed: `night#${stopped?.index ?? ''}`,
      result: null,
      failure: { message: 'The match took longer than 0.4 seconds.' },
    });
    // The bot hangs when 7 cells or fewer are free, and it plays after an odd number of commands.
    expect([3, 5, 7]).toContain(stopped?.commands);
  });

  it('notices a bot that never answers, without waiting for the time limit', async () => {
    const { records } = await run({ matches: 2, bots: ['never-answers', 'first'] });
    expect(codesOf(records)).toEqual(new Set(['MATCH_STALLED']));
    expect(records).toHaveLength(2);
  });

  it('goes on after a match that ends its worker', async () => {
    const { records } = await run({ matches: 12, bots: ['first', 'exits'] });
    expect(records).toHaveLength(12);
    expect(codesOf(records)).toEqual(new Set([null, 'MATCH_CRASHED']));
  });

  it('records a match that needs too much memory', async () => {
    const { records } = await run({ matches: 1, bots: ['eats-memory', 'first'] });
    expect(codesOf(records)).toEqual(new Set(['OUT_OF_MEMORY']));
  });

  it('can be cancelled, and keeps the matches that are over', async () => {
    const controller = new AbortController();
    const { records, cancelled } = await run(
      { matches: 100_000 },
      {
        signal: controller.signal,
        onProgress: (threads) => {
          if (sum(threads) === 50) controller.abort();
        },
      },
    );
    expect(cancelled).toBe(true);
    expect(records).toHaveLength(50);
  });

  it('plays nothing when it is cancelled before the start', async () => {
    const result = await run({}, { signal: AbortSignal.abort() });
    expect(result).toEqual({ records: [], cancelled: true });
  });

  it('refuses an experiment that does not fit the game', async () => {
    await expect(run({ bots: ['Random', 'expert'] })).rejects.toThrow(/no bot "expert"/);
    await expect(run({ bots: ['Random'] })).rejects.toThrow(/needs 2 players/);
    await expect(run({ matches: 0 })).rejects.toThrow(/1 to 100,000 matches/);
    await expect(run({}, { workers: 0 })).rejects.toThrow(/"workers" from 1/);
  });

  it('refuses a game that does not load', async () => {
    const missing = { rules: file('nothing.ts'), bots: null, metrics: null };
    await expect(runSimulation(missing, experiment)).rejects.toThrow(/does not load/);
    const endless = { rules: file('endless-rules.ts'), bots: null, metrics: null };
    await expect(
      runSimulation(endless, experiment, { workers: 2, loadTimeout: 500 }),
    ).rejects.toThrow(/Loading the game took longer than 0.5 seconds/);
  });
});
