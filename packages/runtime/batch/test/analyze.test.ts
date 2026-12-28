import marks, { type State } from '@boardgame-studio/core-test-games/marks';
import type { MatchAnalysis } from '@boardgame-studio/core-engine';
import { DEFAULT_LIMITS, type BundleModules } from '@boardgame-studio/runtime-sandbox';
import { defineBots, defineMetrics, findBots, type AnyBot } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  ANALYZE_CONTRACT_VERSION,
  analyzeInSandbox,
  checkAnalysis,
  replayBatchMatch,
  type AnalyzeRequest,
} from '../src/index.js';

const firstAction: AnyBot = { chooseCommand: ({ actions }) => actions[0] as never };
const bots = defineBots([{ id: 'first', name: 'First', bot: firstAction }]);
const metrics = defineMetrics<State, unknown>([
  {
    id: 'cells',
    name: 'Cells',
    description: 'The cells of a player.',
    perPlayer: true,
    measure: ({ state }, id) => state.board.filter((owner) => owner === id).length,
  },
]);
const modules: BundleModules = {
  rules: { default: marks },
  bots: { default: bots },
  metrics: () => Promise.resolve({ default: metrics }),
};
const experiment = { seed: 'lab', matches: 4, bots: ['first', 'first'] };
const request = (match: AnalyzeRequest['match']): AnalyzeRequest => ({
  contractVersion: ANALYZE_CONTRACT_VERSION,
  kind: 'analyze',
  match,
});
/** The analysis as it leaves the sandbox: as text. */
async function analyze(match: AnalyzeRequest['match'], from = modules) {
  const outcome = await analyzeInSandbox(from, request(match));
  if (!outcome.ok) throw new Error(outcome.failure.message);
  return JSON.parse(JSON.stringify(outcome.analysis)) as MatchAnalysis;
}
const play = async () => {
  const session = await replayBatchMatch(
    { game: marks, bots: findBots(modules.bots ?? {}) },
    experiment,
    1,
  );
  return session.save();
};

describe('analyzing a match in a sandbox', () => {
  it('measures a kept match and one of an experiment in the same way', async () => {
    const saved = await play();
    const kept = {
      savedMatch: JSON.parse(JSON.stringify(saved)) as unknown,
    } as AnalyzeRequest['match'];
    const analysis = await analyze(kept);
    expect(analysis.problem).toBeNull();
    expect(analysis.rows).toHaveLength(4);
    expect(analysis.rows.every(({ values }) => values.length === saved.revision + 1)).toBe(true);
    expect(await analyze({ experiment, index: 1 })).toEqual(analysis);
    expect(checkAnalysis(request(kept), analysis, DEFAULT_LIMITS)).toEqual({ ok: true, analysis });
  });

  it('has the numbers of every game when the metrics cannot be loaded', async () => {
    const broken = { ...modules, metrics: () => Promise.reject(new Error('No file.')) };
    const analysis = await analyze({ experiment, index: 1 }, broken);
    expect(analysis.problem).toContain('No file.');
    expect(analysis.rows.map(({ id }) => id)).toEqual(['turns', 'commands', 'choices']);
  });

  it('refuses what does not follow from the match', async () => {
    const wanted = { experiment, index: 1 };
    const analysis = await analyze(wanted);
    const check = (raw: unknown) => checkAnalysis(request(wanted), raw, DEFAULT_LIMITS).ok;
    const change = (values: MatchAnalysis['rows'][number]['values']) => ({
      ...analysis,
      rows: analysis.rows.map((row, index) => (index === 3 ? { ...row, values } : row)),
    });
    const { values } = analysis.rows[3] ?? { values: [] };
    expect(check(change(values))).toBe(true);
    expect(check(change(values.slice(1)))).toBe(false);
    expect(check(change(values.map((list) => list.slice(1))))).toBe(false);
    expect(check({ ...analysis, rows: [] })).toBe(false);
    expect(check('text')).toBe(false);
    const wrong = await analyzeInSandbox(modules, { ...request(wanted), contractVersion: 0 });
    expect(wrong).toMatchObject({
      ok: false,
      failure: { message: expect.stringContaining('does not fit the contract') as string },
    });
  });
});
