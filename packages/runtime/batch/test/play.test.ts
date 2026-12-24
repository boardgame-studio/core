import marks from '@boardgame-studio/core-test-games/marks';
import { DEFAULT_LIMITS, type BundleModules } from '@boardgame-studio/runtime-sandbox';
import {
  defineBots,
  defineMetrics,
  findBots,
  findMetrics,
  type AnyBot,
} from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  checkMatches,
  createReport,
  PLAY_CONTRACT_VERSION,
  playInSandbox,
  runBatch,
  stoppedMatch,
  type MatchRecord,
  type PlayRequest,
} from '../src/index.js';

const firstAction: AnyBot = { chooseCommand: ({ actions }) => actions[0] as never };
const bots = defineBots([
  { id: 'first', name: 'First', bot: firstAction },
  {
    id: 'broken',
    name: 'Broken',
    bot: {
      chooseCommand: () => {
        throw new Error('x'.repeat(5_000));
      },
    },
  },
]);
const metrics = defineMetrics<{ board: readonly unknown[] }, unknown>([
  {
    id: 'cells',
    name: 'Cells',
    description: 'The cells that are taken.',
    measure: ({ state }) => state.board.filter((owner) => owner !== null).length,
  },
]);
const modules: BundleModules = {
  rules: { default: marks },
  bots: { default: bots },
  metrics: () => Promise.resolve({ default: metrics }),
};
const experiment = { seed: 'lab', matches: 12, bots: ['first', 'Random'], rotateSeats: true };
const request: PlayRequest = {
  contractVersion: PLAY_CONTRACT_VERSION,
  kind: 'play',
  experiment,
  from: 0,
  count: 12,
};
const game = { id: 'marks', version: 1 };

/** The matches as they leave the sandbox: as text. */
async function played(change: Partial<PlayRequest> = {}) {
  const outcome = await playInSandbox(modules, { ...request, ...change });
  if (!outcome.ok) throw new Error(outcome.failure.message);
  return JSON.parse(JSON.stringify(outcome.matches)) as Record<string, unknown>[];
}

describe('playing whole matches in a sandbox', () => {
  it('gives the same report as playing them here, in any parts', async () => {
    const records: MatchRecord[] = [];
    const here = {
      game: marks,
      bots: findBots(modules.bots ?? {}),
      metrics: findMetrics({ default: metrics }),
    };
    for await (const record of runBatch(here, experiment)) records.push(record);
    const parts = [
      { from: 5, count: 7 },
      { from: 0, count: 5 },
    ];
    const matches = [];
    for (const part of parts) {
      const checked = checkMatches(
        { ...request, ...part },
        await played(part),
        DEFAULT_LIMITS,
        game,
      );
      if (!checked.ok) throw new Error(checked.failure.message);
      matches.push(...checked.matches);
    }
    const info = {
      game: { ...game, name: 'Marks', contentHash: null, commit: null, hasChanges: null },
      experiment,
      botNames: ['First', 'Random'],
      metrics,
      createdAt: new Date(0),
      duration: 1,
    };
    const report = createReport(info, matches);
    expect(report).toEqual(createReport(info, records));
    expect(report.summary.endings.failed).toBe(0);
    expect(report.matches[0]?.metrics.cells).toHaveLength(1);
  });

  it('keeps a match that broke, and shortens what the bot said', async () => {
    const change = { experiment: { ...experiment, bots: ['broken', 'first'] }, count: 1 };
    const checked = checkMatches(
      { ...request, ...change },
      await played(change),
      DEFAULT_LIMITS,
      game,
    );
    if (!checked.ok) throw new Error(checked.failure.message);
    expect(checked.matches).toMatchObject([
      { index: 0, seed: 'lab#0', failure: { code: 'BOT_FAILED' }, report: { ending: 'failed' } },
    ]);
    expect(checked.matches[0]?.failure?.message).toHaveLength(2_000);
  });

  it('keeps the moves of each match when asked, and not of a match with too many', async () => {
    const wanted = { count: 1, moveBytes: 1_000 };
    const [kept] = await played(wanted);
    const { moves, ...rest } = kept ?? {};
    expect(moves).toHaveLength(kept?.commands as number);
    expect((moves as unknown[])[0]).toEqual([0, { type: 'PLACE_MARK', cell: 0 }]);
    expect(await played({ count: 1 })).toEqual([rest]);
    expect(await played({ ...wanted, moveBytes: 20 })).toEqual([rest]);

    const check = (changed: unknown, asked: Partial<PlayRequest> = wanted) => {
      const given = [{ ...rest, moves: changed }];
      const checked = checkMatches({ ...request, ...asked }, given, DEFAULT_LIMITS, game);
      return checked.ok ? checked.matches[0]?.moves : checked.failure.message;
    };
    expect(check(moves)).toEqual(moves);
    // A host that did not ask for them does not keep them.
    expect(check(moves, { count: 1 })).toBeUndefined();
    expect(check((moves as unknown[]).slice(1))).toContain('other moves');
    expect(check((moves as [number, unknown][]).map(([, command]) => [2, command]))).toContain(
      'other moves',
    );
  });

  it('fails as a whole when no match can be played', async () => {
    const fail = async (input: unknown, from: BundleModules = modules) => {
      const outcome = await playInSandbox(from, input);
      return outcome.ok ? 'played' : outcome.failure.message;
    };
    expect(await fail({ ...request, experiment: { ...experiment, bots: ['a', 'b'] } })).toContain(
      'has no bot "a"',
    );
    expect(await fail({ ...request, contractVersion: 9 })).toContain('does not fit the contract');
    expect(await fail({ ...request, from: 10 })).toContain('no 12 from 10');
    expect(await fail(request, { rules: {} })).toContain('no game definition');
  });

  it('refuses matches that do not follow from the request', async () => {
    const good = await played();
    const check = (change: (matches: Record<string, unknown>[]) => unknown) => {
      const checked = checkMatches(request, change(structuredClone(good)), DEFAULT_LIMITS, game);
      return checked.ok ? 'fine' : checked.failure.message;
    };
    const first = (change: object) => (all: Record<string, unknown>[]) => [
      { ...all[0], ...change },
      ...all.slice(1),
    ];
    const report = good[0]?.report as Record<string, unknown>;
    expect(check((all) => all)).toBe('fine');
    expect(check((all) => all.slice(1))).toContain('Expected 12 matches');
    expect(check((all) => all.toReversed())).toContain('Match 0 is missing');
    expect(check(() => 'none')).toContain('do not fit the contract');
    expect(check(first({ report: null }))).toContain('whether it failed');
    expect(check(first({ failure: { code: 'X', message: '' } }))).toContain('whether it failed');
    expect(check(first({ commands: 1 }))).toContain('does not follow from the match');
    expect(check(first({ report: { ...report, game: { id: 'chess', version: 1 } } }))).toContain(
      'not of "marks"',
    );
    // The result of one bot cannot be given to another.
    expect(check(first({ report: { ...report, players: [] } }))).toContain('does not follow');
    // The seed and the seats of the sandbox are not used at all.
    const lied = checkMatches(
      request,
      first({ seed: 'other', seats: [] })(good),
      DEFAULT_LIMITS,
      game,
    );
    expect(lied.ok && lied.matches[0]).toMatchObject({ seed: 'lab#0', seats: { length: 2 } });
    const small = checkMatches(request, good, { ...DEFAULT_LIMITS, outputBytes: 100 }, game);
    expect(small).toMatchObject({ ok: false, failure: { code: 'EXECUTION_LIMIT' } });
  });

  it('records a match that the host stopped', () => {
    const failure = { code: 'MATCH_TIMEOUT', message: 'It took longer than 60 seconds.' };
    expect(stoppedMatch(experiment, 3, failure)).toMatchObject({
      index: 3,
      seed: 'lab#3',
      seats: [{ bot: 'Random' }, { bot: 'first' }],
      commands: 0,
      failure,
      report: null,
    });
  });
});
