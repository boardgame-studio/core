import { fileURLToPath } from 'node:url';
import * as marksModule from '@boardgame-studio/core-test-games/marks';
import { randomBot } from '@boardgame-studio/sdk';
import {
  canonicalJson,
  checkDescription,
  checkReport,
  checkStepResult,
  DEFAULT_LIMITS,
  executeStepSafely,
  SANDBOX_CONTRACT_VERSION,
  type BundleSource,
  type ReportRequest,
  type StepOutcome,
  type StepRequest,
} from '@boardgame-studio/runtime-sandbox';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeProvider } from '../src/index.js';
import { bundleGame } from './bundle.js';

const file = (name: string) => fileURLToPath(new URL(`./games/${name}`, import.meta.url));
const provider = createNodeProvider();
const fresh = createNodeProvider({ reuse: false });
let marks: BundleSource;

beforeAll(async () => {
  marks = await bundleGame(file('marks-rules.ts'), file('marks-bots.ts'));
});
afterAll(async () => {
  await Promise.all([provider.close(), fresh.close()]);
});

const start: StepRequest = {
  contractVersion: SANDBOX_CONTRACT_VERSION,
  kind: 'start',
  bots: { boris: 'random' },
  setup: { players: ['ana', 'boris'], seed: 'node' },
};

/** The marks bundle with code added at the end of the rules. */
const withRules = (name: string, code: string): BundleSource => ({
  ...marks,
  contentHash: `${marks.contentHash}-${name}`,
  rules: `${marks.rules}\n${code}\n`,
});

function commandAfter(outcome: StepOutcome): StepRequest {
  if (!outcome.ok || outcome.result.outcome !== 'committed') throw new Error('Expected a commit.');
  const { savedMatch, revisions } = outcome.result;
  const ana = revisions.at(-1)?.updates.find(({ playerId }) => playerId === 'ana');
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    kind: 'command',
    bots: { boris: 'random' },
    savedMatch,
    playerId: 'ana',
    command: ana?.actions[0],
    commandId: `c${String(savedMatch.revision)}`,
    expectedRevision: savedMatch.revision,
  };
}

const METRICS = `export default [{
  id: 'cells', name: 'Cells', description: 'The cells of a player.', perPlayer: true,
  best: 'highest', timeline: true,
  measure: ({ state }, playerId) => state.board.filter((owner) => owner === playerId).length,
}];`;
const withMetrics = (name: string, metrics: string): BundleSource => ({
  ...marks,
  contentHash: `${marks.contentHash}-metrics-${name}`,
  metrics,
});
const game = { id: 'marks', version: 1 };

describe('the report of a match', () => {
  let request: ReportRequest;
  beforeAll(async () => {
    const outcome = await provider.step(marks, start, DEFAULT_LIMITS);
    const next = await provider.step(marks, commandAfter(outcome), DEFAULT_LIMITS);
    if (!next.ok || next.result.outcome !== 'committed') throw new Error('Expected a commit.');
    const { savedMatch } = next.result;
    request = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'report',
      savedMatch,
      bots: { boris: 'random' },
      ending: 'abandoned',
      times: Array.from({ length: savedMatch.revision + 1 }, (_item, index) => index * 1000),
    };
  });

  it('has the times and the bots of the host, and the metrics of the game', async () => {
    for (const one of [provider, fresh]) {
      const outcome = await one.report(withMetrics('good', METRICS), request, DEFAULT_LIMITS);
      if (!outcome.ok) throw new Error(outcome.failure.message);
      expect(outcome.report).toMatchObject({
        ending: 'abandoned',
        commands: 2,
        duration: 2000,
        players: [
          { bot: null, thinking: [1000] },
          { bot: 'random', thinking: null },
        ],
        metrics: { cells: { version: 1, values: [1, 1] } },
        problems: [],
      });
      expect(checkReport(request, outcome.report, DEFAULT_LIMITS, game)).toEqual(outcome);
    }
  });

  it('is there without the metrics when their module breaks, and steps go on', async () => {
    const broken = withMetrics('broken', "throw new Error('Oops.');");
    expect((await provider.step(broken, start, DEFAULT_LIMITS)).ok).toBe(true);
    const outcome = await provider.report(broken, request, DEFAULT_LIMITS);
    if (!outcome.ok) throw new Error(outcome.failure.message);
    expect(outcome.report).toMatchObject({
      commands: 2,
      metrics: {},
      problems: [{ metric: 'metrics.js', message: 'ERROR: Oops.' }],
    });
    const described = await provider.describe(broken, DEFAULT_LIMITS);
    expect(described.ok ? '' : described.failure.message).toBe('ERROR: Oops.');
  });

  it('cannot import anything or run forever', async () => {
    const curious = withMetrics('curious', "import 'node:fs'; export default [];");
    const outcome = await provider.report(curious, request, DEFAULT_LIMITS);
    if (!outcome.ok) throw new Error(outcome.failure.message);
    expect(outcome.report.problems[0]?.message).toContain('may not import');
    const endless = withMetrics(
      'endless',
      METRICS.replace('state.board.filter((owner) => owner === playerId).length', '{ for (;;); }'),
    );
    const stopped = await provider.report(endless, request, { ...DEFAULT_LIMITS, cpuMs: 300 });
    expect(stopped).toMatchObject({ ok: false, failure: { code: 'EXECUTION_TIMEOUT' } });
  });

  it('is refused by the trusted side when it does not follow from the match', async () => {
    const outcome = await provider.report(marks, request, DEFAULT_LIMITS);
    if (!outcome.ok) throw new Error(outcome.failure.message);
    const { report } = outcome;
    const check = (raw: unknown) => {
      const checked = checkReport(request, raw, DEFAULT_LIMITS, game);
      return checked.ok ? 'fine' : checked.failure.message;
    };
    const other = 'The report does not follow from the match.';
    expect(check(report)).toBe('fine');
    expect(check({ ...report, game: { id: 'chess', version: 1 } })).toContain('not of "marks"');
    expect(check({ ...report, commands: 'many' })).toContain('does not fit its format');
    expect(check({ ...report, commands: 99 })).toBe(other);
    expect(check({ ...report, winners: [7] })).toBe(other);
    expect(check({ ...report, players: report.players.slice(1) })).toBe(other);
    // A bot that plays for a person would hide who made the moves.
    expect(
      check({ ...report, players: report.players.map((one) => ({ ...one, bot: null })) }),
    ).toBe(other);
  });

  it('lists the metrics in the description', async () => {
    const outcome = await provider.describe(withMetrics('good', METRICS), DEFAULT_LIMITS);
    if (!outcome.ok) throw new Error(outcome.failure.message);
    expect(outcome.description.metrics).toEqual([
      {
        id: 'cells',
        name: 'Cells',
        description: 'The cells of a player.',
        version: 1,
        kind: 'number',
        perPlayer: true,
        timeline: true,
        best: 'highest',
      },
    ]);
    expect(checkDescription(outcome.description, DEFAULT_LIMITS, game).ok).toBe(true);
  });
});

describe('the Node provider', () => {
  it('plays the tutorial of a bundle, beside its normal matches', async () => {
    const steps = [{ title: 'First', text: 'Take the middle.' }];
    const taught = {
      ...marks,
      contentHash: `${marks.contentHash}-taught`,
      tutorial: `export default { steps: ${JSON.stringify(steps)} };`,
    };
    const described = await provider.describe(taught, DEFAULT_LIMITS);
    expect(described).toMatchObject({
      description: { tutorial: { players: 2, bot: 'random' } },
    });
    const lessonOf = async (request: StepRequest) => {
      const outcome = await provider.step(taught, request, DEFAULT_LIMITS);
      if (!outcome.ok || outcome.result.outcome !== 'committed') throw new Error('Not started.');
      return outcome.result.revisions[0]?.updates[0]?.lesson;
    };
    expect(await lessonOf({ ...start, tutorial: true })).toMatchObject({ step: 1, ...steps[0] });
    expect(await lessonOf(start)).toBeUndefined();
  });

  it('describes the bots and the options of a game', async () => {
    const outcome = await provider.describe(marks, DEFAULT_LIMITS);
    if (!outcome.ok) throw new Error(outcome.failure.message);
    const { description } = outcome;
    expect(description.bots).toEqual([
      { id: 'random', name: 'Random', description: 'Plays any legal move.' },
    ]);
    expect(description.optionsSchema).toMatchObject({ type: 'object' });
    const game = { id: 'marks', version: 1 };
    expect(checkDescription(description, DEFAULT_LIMITS, game).ok).toBe(true);
    const other = checkDescription(description, DEFAULT_LIMITS, { id: 'chess', version: 1 });
    expect(other.ok ? '' : other.failure.message).toContain('not of "chess"');
    const twice = { ...description, bots: [...description.bots, ...description.bots] };
    expect(checkDescription(twice, DEFAULT_LIMITS, game).ok).toBe(false);
  });

  it('describes and plays a bundle from before defineBots, whose bots are exports', async () => {
    const old: BundleSource = {
      ...marks,
      contentHash: 'old-marks',
      bots: `export const first = { chooseCommand: ({ actions }) => actions[0] };\nexport const VERSION = 1;`,
    };
    const outcome = await provider.describe(old, DEFAULT_LIMITS);
    expect(outcome.ok && outcome.description.bots).toEqual([
      { id: 'first', name: 'first', description: null },
      { id: 'Random', name: 'Random', description: 'Plays any legal move.' },
    ]);
    const played = await provider.step(old, { ...start, bots: { ana: 'first' } }, DEFAULT_LIMITS);
    expect(played.ok && played.result.outcome === 'committed' && played.result.botMoves).toBe(1);
  });

  it('stops a game that never finishes loading when it is described', async () => {
    const stuck = withRules('stuck', 'for (;;);');
    const outcome = await provider.describe(stuck, { ...DEFAULT_LIMITS, cpuMs: 300 });
    expect(outcome.ok ? '' : outcome.failure.code).toBe('EXECUTION_TIMEOUT');
  });

  it('plays a match to the end, with results that pass the checks', async () => {
    const expected = { id: 'marks', version: 1 };
    let request: StepRequest = start;
    let outcome = await provider.step(marks, request, DEFAULT_LIMITS);
    for (let turn = 0; turn < 9; turn++) {
      if (!outcome.ok) throw new Error(outcome.failure.message);
      expect(checkStepResult(request, outcome.result, DEFAULT_LIMITS, expected).ok).toBe(true);
      if (outcome.result.outcome !== 'committed') break;
      const last = outcome.result.revisions.at(-1)?.updates[0];
      if (last?.result != null) break;
      request = commandAfter(outcome);
      outcome = await provider.step(marks, request, DEFAULT_LIMITS);
    }
    expect(outcome.ok && outcome.result.outcome === 'committed').toBe(true);
    if (outcome.ok && outcome.result.outcome === 'committed') {
      expect(outcome.result.revisions.at(-1)?.updates[0]?.result).not.toBeNull();
    }
  });

  it('takes back a step in a match that allows undo', async () => {
    const expected = { id: 'marks', version: 1 };
    const undoable: StepRequest = {
      ...start,
      setup: { ...start.setup, allowUndo: true },
    };
    const begun = await provider.step(marks, undoable, DEFAULT_LIMITS);
    const moved = await provider.step(marks, commandAfter(begun), DEFAULT_LIMITS);
    if (!moved.ok || moved.result.outcome !== 'committed') throw new Error('Expected a commit.');
    const undo: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'undo',
      bots: { boris: 'random' },
      savedMatch: moved.result.savedMatch,
    };
    const undone = await provider.step(marks, undo, DEFAULT_LIMITS);
    if (!undone.ok) throw new Error(undone.failure.message);
    expect(checkStepResult(undo, undone.result, DEFAULT_LIMITS, expected).ok).toBe(true);
    expect(undone.result).toMatchObject({ outcome: 'committed', botMoves: 0 });
  });

  it('gives the same bytes as the same step in this process, in a reused and a fresh worker', async () => {
    const here = await executeStepSafely(
      { rules: marksModule, bots: { random: randomBot } },
      start,
    );
    const reused = await provider.step(marks, start, DEFAULT_LIMITS);
    const again = await provider.step(marks, start, DEFAULT_LIMITS);
    const alone = await fresh.step(marks, start, DEFAULT_LIMITS);
    expect(canonicalJson(reused)).toBe(canonicalJson(here));
    expect(canonicalJson(again)).toBe(canonicalJson(here));
    expect(canonicalJson(alone)).toBe(canonicalJson(here));
  });

  it('stops a step that runs too long, and the next step gets a new worker', async () => {
    const looping = withRules('loop', 'for (;;) {}');
    const limits = { ...DEFAULT_LIMITS, cpuMs: 300 };
    const began = Date.now();
    expect(await provider.step(looping, start, limits)).toMatchObject({
      ok: false,
      failure: { code: 'EXECUTION_TIMEOUT' },
    });
    expect(Date.now() - began).toBeLessThan(3_000);
    expect(await provider.step(marks, start, DEFAULT_LIMITS)).toMatchObject({ ok: true });
  });

  it('refuses a request above the input limit without starting a worker', async () => {
    expect(await provider.step(marks, start, { ...DEFAULT_LIMITS, inputBytes: 10 })).toMatchObject({
      ok: false,
      failure: { code: 'EXECUTION_LIMIT' },
    });
  });

  it('lets the bundle import nothing', async () => {
    for (const specifier of ['node:fs', 'node:child_process', 'https://example.com/x.js']) {
      const outcome = await provider.step(
        withRules(specifier, `await import(${JSON.stringify(specifier)});`),
        start,
        DEFAULT_LIMITS,
      );
      expect(outcome).toMatchObject({ ok: false, failure: { code: 'EXECUTION_ERROR' } });
      if (!outcome.ok) expect(outcome.failure.message).toContain('may not import');
    }
  });

  it('hides the environment, process and the network', async () => {
    const probe = withRules(
      'probe',
      `const seen = ['process', 'fetch', 'WebSocket', 'BroadcastChannel']
        .filter((name) => globalThis[name] !== undefined);
      if (seen.length > 0) throw new Error('Visible: ' + seen.join(', '));`,
    );
    expect(await provider.step(probe, start, DEFAULT_LIMITS)).toMatchObject({ ok: true });
  });

  it('reports a bundle that does not load', async () => {
    const broken = { ...marks, contentHash: 'broken', rules: 'export default {' };
    expect(await provider.step(broken, start, DEFAULT_LIMITS)).toMatchObject({
      ok: false,
      failure: { code: 'EXECUTION_ERROR' },
    });
  });
});
