import { fileURLToPath } from 'node:url';
import * as marksModule from '@boardgame-studio/core-test-games/marks';
import { randomAgent } from '@boardgame-studio/sdk';
import {
  canonicalJson,
  checkStepResult,
  DEFAULT_LIMITS,
  executeStepSafely,
  SANDBOX_CONTRACT_VERSION,
  type BundleSource,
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
  marks = await bundleGame(file('marks-rules.ts'), file('marks-agents.ts'));
});
afterAll(async () => {
  await Promise.all([provider.close(), fresh.close()]);
});

const start: StepRequest = {
  contractVersion: SANDBOX_CONTRACT_VERSION,
  kind: 'start',
  agents: { boris: 'random' },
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
    agents: { boris: 'random' },
    savedMatch,
    playerId: 'ana',
    command: ana?.actions[0],
    commandId: `c${String(savedMatch.revision)}`,
    expectedRevision: savedMatch.revision,
  };
}

describe('the Node provider', () => {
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
      agents: { boris: 'random' },
      savedMatch: moved.result.savedMatch,
    };
    const undone = await provider.step(marks, undo, DEFAULT_LIMITS);
    if (!undone.ok) throw new Error(undone.failure.message);
    expect(checkStepResult(undo, undone.result, DEFAULT_LIMITS, expected).ok).toBe(true);
    expect(undone.result).toMatchObject({ outcome: 'committed', agentMoves: 0 });
  });

  it('gives the same bytes as the same step in this process, in a reused and a fresh worker', async () => {
    const here = await executeStepSafely(
      { rules: marksModule, agents: { random: randomAgent } },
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
