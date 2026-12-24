import { fileURLToPath } from 'node:url';
import marks from '@boardgame-studio/core-test-games/marks';
import {
  checkConformance,
  checkStepResult,
  DEFAULT_LIMITS,
  SANDBOX_CONTRACT_VERSION,
  type BundleSource,
  type ExecutionLimits,
  type GameExecutionProvider,
  type StepRequest,
} from '@boardgame-studio/runtime-sandbox';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeProvider } from '../src/index.js';
import { bundleGame } from './bundle.js';

/**
 * Bundles that try to break the sandbox (#60). For each, the provider must stop or refuse it with a
 * clear code, or the trusted side's check must refuse its result, so nothing is committed.
 */
const file = (name: string) => fileURLToPath(new URL(`./games/${name}`, import.meta.url));
const provider = createNodeProvider();
const fresh = createNodeProvider({ reuse: false });
const expected = { id: marks.id, version: marks.version };
const limits: ExecutionLimits = { ...DEFAULT_LIMITS, cpuMs: 1_000 };
let base: BundleSource;
const built = new Map<string, BundleSource>();

beforeAll(async () => {
  base = await bundleGame(file('marks-rules.ts'), file('marks-bots.ts'));
  for (const name of [
    'loop-transition',
    'huge-state',
    'deep-state',
    'many-events',
    'leaky-globals',
    'throwing-view',
  ]) {
    built.set(name, await bundleGame(file(`hostile/${name}.ts`)));
  }
  const looping = await bundleGame(file('marks-rules.ts'), file('hostile/loop-bot.ts'));
  built.set('loop-bot', { ...looping, contentHash: `${looping.contentHash}-loop-bot` });
}, 60_000);
afterAll(async () => {
  await Promise.all([provider.close(), fresh.close()]);
});

const bundle = (name: string): BundleSource => {
  const found = built.get(name);
  if (found === undefined) throw new Error(`No fixture "${name}".`);
  return found;
};

/** The marks bundle with code added at the top level of the rules. */
const withRules = (name: string, code: string): BundleSource => ({
  ...base,
  contentHash: `${base.contentHash}-${name}`,
  rules: `${base.rules}\n${code}\n`,
});

const start = (players = ['ana', 'boris'], bots: Record<string, string> = {}): StepRequest => ({
  contractVersion: SANDBOX_CONTRACT_VERSION,
  kind: 'start',
  bots,
  setup: { players, seed: 'hostile' },
});

/** What the trusted side would do with a step: `COMMITTED`, or the code that stops it. */
async function attempt(
  target: BundleSource,
  request: StepRequest,
  stepLimits = limits,
  on: GameExecutionProvider = provider,
): Promise<string> {
  const outcome = await on.step(target, request, stepLimits);
  if (!outcome.ok) return outcome.failure.code;
  const checked = checkStepResult(request, outcome.result, stepLimits, expected);
  if (!checked.ok) return checked.failure.code;
  return checked.result.outcome === 'committed' ? 'COMMITTED' : `REFUSED ${checked.result.code}`;
}

/** The first command step of a match of the marks game, from a start on the same bundle. */
async function firstCommand(target: BundleSource): Promise<StepRequest> {
  const outcome = await provider.step(target, start(), limits);
  if (!outcome.ok || outcome.result.outcome !== 'committed') throw new Error('No start.');
  const { savedMatch } = outcome.result;
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    kind: 'command',
    bots: {},
    savedMatch,
    playerId: 'ana',
    command: { type: 'PLACE_MARK', cell: 4 },
    commandId: 'c1',
    expectedRevision: savedMatch.revision,
  };
}

describe('hostile bundles', () => {
  it('stop at the deadline when they loop forever', async () => {
    const looping = bundle('loop-transition');
    expect(await attempt(looping, await firstCommand(looping))).toBe('EXECUTION_TIMEOUT');
    expect(await attempt(bundle('loop-bot'), start(['ana', 'boris'], { ana: 'looping' }))).toBe(
      'EXECUTION_TIMEOUT',
    );
    expect(await attempt(withRules('top-loop', 'for (;;) {}'), start())).toBe('EXECUTION_TIMEOUT');
  });

  it('stop at the deadline when they block the thread', async () => {
    const blocking = withRules(
      'atomics',
      'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);',
    );
    expect(await attempt(blocking, start())).toBe('EXECUTION_TIMEOUT');
  });

  it('are refused when they return a huge state, a deep one or thousands of events', async () => {
    expect(await attempt(bundle('huge-state'), start())).toBe('EXECUTION_LIMIT');
    expect(await attempt(bundle('deep-state'), start())).toBe('EXECUTION_LIMIT');
    const noisy = bundle('many-events');
    expect(await attempt(noisy, await firstCommand(noisy))).toBe('EXECUTION_LIMIT');
  });

  it('are stopped when they use up their memory', { timeout: 20_000 }, async () => {
    const small = createNodeProvider({ memoryMb: 32 });
    try {
      const greedy = withRules(
        'memory',
        'const kept = []; for (;;) kept.push(new Array(1e5).fill(kept.length));',
      );
      expect(await attempt(greedy, start(), { ...limits, cpuMs: 15_000 }, small)).toBe(
        'EXECUTION_LIMIT',
      );
    } finally {
      await small.close();
    }
  });

  it('fail with EXECUTION_ERROR when their view throws', async () => {
    expect(await attempt(bundle('throwing-view'), start())).toBe('EXECUTION_ERROR');
  });

  it('cannot reach the network, the files or the process', async () => {
    const tries = {
      fetch: "await fetch('https://example.com');",
      eval: 'await eval("import(\'node:fs\')");',
      function: 'await new Function("return import(\'node:net\')")();',
      constructor: "globalThis.constructor.constructor('return process')().env;",
      require: "require('node:fs');",
      worker: "await import('node:worker_threads');",
    };
    for (const [name, code] of Object.entries(tries)) {
      expect(await attempt(withRules(name, code), start()), name).toBe('EXECUTION_ERROR');
    }
  });

  // It starts a worker for each step, which takes long on a busy computer.
  it(
    'can keep data in module globals in a reused worker, and the conformance suite fails them',
    { timeout: 20_000 },
    async () => {
      const leaky = bundle('leaky-globals');
      const seenBy = async (on: GameExecutionProvider, players: string[]) => {
        const outcome = await on.step(leaky, start(players), limits);
        if (!outcome.ok || outcome.result.outcome !== 'committed') throw new Error('No start.');
        return (outcome.result.savedMatch.state as { seen: string[] }).seen;
      };
      // This is the risk docs/decisions/bundles.md accepts for one isolate per bundle: the second match sees the first.
      await seenBy(provider, ['secret-a', 'secret-b']);
      expect(await seenBy(provider, ['ana', 'boris'])).toEqual(['secret-a', 'secret-b']);
      // A fresh worker for each step keeps nothing.
      await seenBy(fresh, ['secret-a', 'secret-b']);
      expect(await seenBy(fresh, ['ana', 'boris'])).toEqual([]);

      const reused = createNodeProvider();
      const report = await checkConformance({
        provider: reused,
        reference: fresh,
        cases: [
          {
            name: 'leaky',
            bundle: leaky,
            game: expected,
            setup: { players: ['ana', 'boris'], seed: 'leak' },
            bots: {},
          },
        ],
      });
      await reused.close();
      expect(report.ok).toBe(false);
      expect(report.failures.map(({ message }) => message).join('\n')).toMatch(/module globals/);
    },
  );
});
