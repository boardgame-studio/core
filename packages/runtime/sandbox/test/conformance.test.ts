import marks, * as marksModule from '@boardgame-studio/core-test-games/marks';
import { randomBot, type GameDefinition } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  checkConformance,
  createInProcessProvider,
  playCase,
  type BundleModules,
  type ConformanceCase,
  type GameExecutionProvider,
} from '../src/index.js';

const honest: BundleModules = { rules: marksModule, bots: { random: randomBot } };

const cases: ConformanceCase[] = [
  {
    name: 'marks with one bot',
    bundle: { contentHash: 'marks', rules: '', bots: '' },
    game: { id: marks.id, version: marks.version },
    setup: { players: ['ana', 'boris'], seed: 'one' },
    bots: { boris: 'random' },
  },
  {
    name: 'marks with two bots',
    bundle: { contentHash: 'marks', rules: '', bots: '' },
    game: { id: marks.id, version: marks.version },
    setup: { players: ['ana', 'boris'], seed: 'two' },
    bots: { ana: 'random', boris: 'random' },
  },
  {
    name: 'marks with undo',
    bundle: { contentHash: 'marks', rules: '', bots: '' },
    game: { id: marks.id, version: marks.version },
    setup: { players: ['ana', 'boris'], seed: 'three', allowUndo: true },
    bots: { boris: 'random' },
  },
];

const reference = () => createInProcessProvider(() => Promise.resolve(honest));

/** The marks game with a module global: every view counts how often a view was made before. */
function leaky(): BundleModules {
  let views = 0;
  const game = marks as GameDefinition<unknown, never, never, object, unknown, never>;
  return {
    rules: {
      default: {
        ...game,
        getPlayerView: (state: unknown, playerId: string) => ({
          ...game.getPlayerView(state, playerId),
          views: (views += 1),
        }),
      },
    },
    bots: honest.bots,
  };
}

describe('the conformance suite', () => {
  it('passes a provider that plays as the reference, refusals included', async () => {
    const report = await checkConformance({ provider: reference(), reference: reference(), cases });
    expect(report).toEqual({ ok: true, failures: [] });

    const [first] = cases;
    if (first === undefined) throw new Error('No case.');
    const transcript = await playCase(reference(), first);
    const codes = transcript.flatMap((line) => /"code":"([A-Z_]+)"/.exec(line)?.slice(1) ?? []);
    expect(codes).toEqual(expect.arrayContaining(['STALE_REVISION', 'DUPLICATE_COMMAND']));
    expect(transcript.some((line) => line.includes('"outcome":"refused"'))).toBe(true);
    expect(transcript.at(-1)).toMatch(/"result":\{/);
  });

  it('fails a game that keeps data in module globals between steps', async () => {
    const provider = createInProcessProvider(() => Promise.resolve(leaky()));
    const report = await checkConformance({
      provider,
      reference: createInProcessProvider(() => Promise.resolve(leaky())),
      cases: cases.slice(0, 1),
    });
    expect(report.ok).toBe(false);
    expect(report.failures[0]?.message).toMatch(/module globals/);
  });

  it('fails a provider whose results differ from the reference', async () => {
    const inner = reference();
    const tampering: GameExecutionProvider = {
      name: 'tampering',
      describe: (bundle, limits) => inner.describe(bundle, limits),
      report: (bundle, request, limits) => inner.report(bundle, request, limits),
      async step(bundle, request, limits) {
        const outcome = await inner.step(bundle, request, limits);
        return outcome.ok && outcome.result.outcome === 'committed'
          ? { ...outcome, result: { ...outcome.result, botMoves: outcome.result.botMoves + 1 } }
          : outcome;
      },
    };
    const report = await checkConformance({ provider: tampering, reference: reference(), cases });
    expect(report.ok).toBe(false);
    expect(report.failures[0]?.message).toMatch(/differs from the reference at step 1/);
  });
});
