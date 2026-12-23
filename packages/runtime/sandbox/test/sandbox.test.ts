import marks, * as marksModule from '@boardgame-studio/core-test-games/marks';
import { accept, randomAgent } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  checkStepRequest,
  checkStepResult,
  DEFAULT_LIMITS,
  executeStep,
  executeStepSafely,
  jsonBytes,
  SANDBOX_CONTRACT_VERSION,
  type StepRequest,
  type StepResult,
} from '../src/index.js';

const modules = { rules: marksModule, agents: { random: randomAgent } };
const expected = { id: marks.id, version: marks.version };
const setup = { players: ['ana', 'boris'], seed: 'sandbox' };

const start = (agents: Record<string, string> = {}): StepRequest => ({
  contractVersion: SANDBOX_CONTRACT_VERSION,
  kind: 'start',
  agents,
  setup,
});

function committed(result: StepResult) {
  if (result.outcome !== 'committed') throw new Error(`Refused: ${result.code}`);
  return result;
}

/** A started match where Ana plays by hand and Boris is a server agent. */
async function started() {
  const request = start({ boris: 'random' });
  const result = committed(await executeStep(modules, request));
  return { request, result };
}

function commandOf(result: Extract<StepResult, { outcome: 'committed' }>, commandId = 'c1') {
  const last = result.revisions.at(-1);
  const update = last?.updates.find(({ playerId }) => playerId === 'ana');
  const [command] = update?.actions ?? [];
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    kind: 'command',
    agents: { boris: 'random' },
    savedMatch: result.savedMatch,
    playerId: 'ana',
    command,
    commandId,
    expectedRevision: result.savedMatch.revision,
  } as StepRequest;
}

describe('a step inside the sandbox', () => {
  it('starts a match, with one update for each player', async () => {
    const { request, result } = await started();
    expect(result.revisions[0]?.revision).toBe(0);
    expect(result.revisions[0]?.updates.map(({ playerId }) => playerId)).toEqual(['ana', 'boris']);
    expect(checkStepResult(request, result, DEFAULT_LIMITS, expected)).toEqual({
      ok: true,
      result,
    });
  });

  it('applies a command, then lets the server agent answer, in one step', async () => {
    const { result: first } = await started();
    const request = commandOf(first);
    const result = committed(await executeStep(modules, request));
    expect(result.revisions.map(({ revision }) => revision)).toEqual([
      first.savedMatch.revision + 1,
      first.savedMatch.revision + 2,
    ]);
    expect(result.agentMoves).toBe(1);
    // The agent's seat chooses no commands on a screen.
    const boris = result.revisions[0]?.updates.find(({ playerId }) => playerId === 'boris');
    expect(boris?.actions).toEqual([]);
    expect(result.revisions[0]?.updates[0]?.commandId).toBe('c1');
    expect(checkStepResult(request, result, DEFAULT_LIMITS, expected).ok).toBe(true);
  });

  it('gives the time limit of each revision, and takes a timeout step for it', async () => {
    const { result } = await started();
    expect(result.revisions.map(({ timeLimit }) => timeLimit)).toEqual(
      result.revisions.map(() => null),
    );

    // Marks with a limit of 30 seconds for each turn; at the end of the time, nothing happens.
    const timed = {
      rules: {
        default: {
          ...marks,
          timer: {
            getTimeLimit: ({ board }: { board: readonly unknown[] }) => ({
              id: `turn-${String(board.filter((cell) => cell !== null).length)}`,
              seconds: 30,
            }),
            onTimeout: (state: unknown) => accept(state, []),
          },
        },
      },
    };
    const request = start();
    const first = committed(await executeStep(timed, request));
    expect(first.revisions[0]?.timeLimit).toEqual({ id: 'turn-0', seconds: 30 });
    expect(checkStepResult(request, first, DEFAULT_LIMITS, expected).ok).toBe(true);

    const timeout: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'timeout',
      agents: {},
      savedMatch: first.savedMatch,
      limitId: 'turn-0',
    };
    const after = committed(await executeStep(timed, timeout));
    expect(after.revisions.map(({ revision, timeLimit }) => [revision, timeLimit])).toEqual([
      [1, { id: 'turn-0', seconds: 30 }],
    ]);
    expect(checkStepResult(timeout, after, DEFAULT_LIMITS, expected).ok).toBe(true);
  });

  it('gives the same result every time, byte for byte', async () => {
    const { result: first } = await started();
    const request = commandOf(first);
    const [a, b] = await Promise.all([
      executeStep(modules, request),
      executeStep(modules, request),
    ]);
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('refuses a repeated command, a stale revision and an illegal move, and changes nothing', async () => {
    const { result: first } = await started();
    const request = commandOf(first);
    const second = committed(await executeStep(modules, request));
    const again = {
      ...request,
      savedMatch: second.savedMatch,
      expectedRevision: second.savedMatch.revision,
    } as StepRequest;
    const repeated = await executeStep(modules, again);
    expect(repeated).toMatchObject({
      outcome: 'refused',
      source: 'engine',
      code: 'DUPLICATE_COMMAND',
      revision: first.savedMatch.revision + 1,
    });
    expect(checkStepResult(again, repeated, DEFAULT_LIMITS, expected).ok).toBe(true);

    const stale = { ...request, commandId: 'c2', expectedRevision: 99 } as StepRequest;
    expect(await executeStep(modules, stale)).toMatchObject({
      outcome: 'refused',
      code: 'STALE_REVISION',
    });

    // The same cell again is taken: the rules refuse it, and the whole refusal comes back.
    const taken = { ...again, commandId: 'c4' } as StepRequest;
    expect(await executeStep(modules, taken)).toMatchObject({
      outcome: 'refused',
      source: 'rules',
      code: 'CELL_OCCUPIED',
      message: 'This cell is already taken.',
    });

    const illegal = { ...request, commandId: 'c3', command: { type: 'nonsense' } } as StepRequest;
    const refused = await executeStep(modules, illegal);
    expect(refused).toMatchObject({ outcome: 'refused', revision: first.savedMatch.revision });
    expect(checkStepResult(illegal, refused, DEFAULT_LIMITS, expected).ok).toBe(true);
  });

  it('stops agents at the move limit, and a continue step goes on from there', async () => {
    const limits = { ...DEFAULT_LIMITS, maxAgentMoves: 3 };
    const request = start({ ana: 'random', boris: 'random' });
    const first = committed(await executeStep(modules, request, limits));
    expect(first.agentMoves).toBe(3);
    expect(first.savedMatch.revision).toBe(3);
    const next: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'continue',
      agents: { ana: 'random', boris: 'random' },
      savedMatch: first.savedMatch,
    };
    const second = committed(await executeStep(modules, next, limits));
    expect(second.revisions[0]?.revision).toBe(4);
    expect(checkStepResult(next, second, limits, expected).ok).toBe(true);
  });

  it('plays one random legal move as a fallback, without the code of the agent', async () => {
    let calls = 0;
    const broken = {
      rules: marksModule,
      agents: {
        broken: {
          chooseCommand() {
            calls += 1;
            throw new Error('No idea.');
          },
        },
      },
    };
    const agents = { ana: 'broken', boris: 'broken' };
    const first = committed(
      await executeStep(broken, start(agents), { ...DEFAULT_LIMITS, maxAgentMoves: 0 }),
    );
    const next: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'continue',
      agents,
      savedMatch: first.savedMatch,
    };
    expect(await executeStepSafely(broken, next)).toMatchObject({
      ok: false,
      failure: { code: 'EXECUTION_ERROR' },
    });
    expect(calls).toBe(1);

    const fallback: StepRequest = { ...next, fallback: true };
    const moved = committed(await executeStep(broken, fallback));
    expect(calls).toBe(1);
    // One move only, although Boris is an agent too.
    expect(moved.agentMoves).toBe(1);
    expect(moved.savedMatch.revision).toBe(1);
    expect(checkStepResult(fallback, moved, DEFAULT_LIMITS, expected).ok).toBe(true);
    // The same match gives the same move.
    expect(canonicalJson(await executeStep(broken, fallback))).toBe(canonicalJson(moved));

    const two = { ...moved, agentMoves: 2 };
    expect(checkStepResult(fallback, two, DEFAULT_LIMITS, expected)).toMatchObject({
      ok: false,
      failure: { code: 'INVALID_RESULT' },
    });
  });

  it('has no fallback when no agent is to move, or when the game lists no moves', async () => {
    const { result } = await started();
    const next: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'continue',
      agents: { boris: 'random' },
      savedMatch: result.savedMatch,
      fallback: true,
    };
    expect(await executeStep(modules, next)).toMatchObject({
      outcome: 'refused',
      code: 'NOTHING_TO_DO',
    });

    const silent = { ...marks, getAvailableActions: undefined };
    const outcome = await executeStepSafely(
      { ...modules, rules: { default: silent } },
      { ...next, agents: { ana: 'random' } },
    );
    expect(outcome).toMatchObject({ ok: false, failure: { code: 'EXECUTION_ERROR' } });
    expect(outcome.ok ? '' : outcome.failure.message).toContain('NO_AVAILABLE_ACTIONS');
  });

  it('takes back steps in a match that allows undo, and the agents wait', async () => {
    const request: StepRequest = {
      ...start({ boris: 'random' }),
      kind: 'start',
      setup: { ...setup, allowUndo: true },
    };
    const begun = committed(await executeStep(modules, request));
    // Ana moves, and the agent answers in the same step: revisions 1 and 2.
    const moved = committed(await executeStep(modules, commandOf(begun)));
    expect(moved.savedMatch.revision).toBe(2);

    const undo: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'undo',
      agents: { boris: 'random' },
      savedMatch: moved.savedMatch,
      steps: 2,
    };
    const undone = committed(await executeStep(modules, undo));
    expect(undone.agentMoves).toBe(0);
    expect(undone.revisions.map(({ revision }) => revision)).toEqual([3]);
    expect(undone.savedMatch.history.at(-1)).toMatchObject({ kind: 'undo', revision: 3, to: 0 });
    // Back at the start: Ana's turn again, with the same actions as at revision 0.
    const ana = undone.revisions[0]?.updates.find(({ playerId }) => playerId === 'ana');
    expect(ana?.activePlayers).toEqual(['ana']);
    expect(ana?.actions).toEqual(
      begun.revisions[0]?.updates.find(({ playerId }) => playerId === 'ana')?.actions,
    );
    expect(checkStepResult(undo, undone, DEFAULT_LIMITS, expected)).toMatchObject({ ok: true });

    // More steps than there are: refused, and the match stays.
    expect(
      await executeStep(modules, { ...undo, savedMatch: undone.savedMatch, steps: 9 }),
    ).toMatchObject({
      outcome: 'refused',
      source: 'engine',
      code: 'INVALID_ARGUMENT',
      revision: 3,
    });
    // The trusted side refuses an undo that let an agent move.
    expect(
      checkStepResult(undo, { ...undone, agentMoves: 1 }, DEFAULT_LIMITS, expected),
    ).toMatchObject({ ok: false });
  });

  it('refuses an undo in a match that does not allow it', async () => {
    const { result } = await started();
    const moved = committed(await executeStep(modules, commandOf(result)));
    const undo: StepRequest = {
      contractVersion: SANDBOX_CONTRACT_VERSION,
      kind: 'undo',
      agents: { boris: 'random' },
      savedMatch: moved.savedMatch,
    };
    expect(await executeStep(modules, undo)).toMatchObject({
      outcome: 'refused',
      code: 'UNDO_NOT_ALLOWED',
      revision: moved.savedMatch.revision,
    });
  });

  it('turns an error of the game into EXECUTION_ERROR, without the state of the match', async () => {
    const broken = {
      agents: modules.agents,
      rules: {
        default: {
          ...marks,
          transition: () => {
            throw new Error('Out of cheese.');
          },
        },
      },
    };
    const { result: first } = await started();
    const outcome = await executeStepSafely(broken, commandOf(first));
    expect(outcome).toMatchObject({ ok: false, failure: { code: 'EXECUTION_ERROR' } });
    if (!outcome.ok) expect(outcome.failure.message).toContain('Out of cheese.');
  });

  it('fails a bundle without a game, or a seat whose agent does not exist', async () => {
    const noGame = await executeStepSafely({ rules: {} }, start());
    expect(noGame.ok ? '' : noGame.failure.message).toMatch(/^INVALID_BUNDLE/);
    const noAgent = await executeStepSafely(modules, start({ boris: 'genius' }));
    expect(noAgent.ok ? '' : noAgent.failure.message).toMatch(/^UNKNOWN_AGENT/);
  });
});

describe('the checks of the trusted side', () => {
  /** A good result to spoil in each test. */
  async function good() {
    const { result: first } = await started();
    const request = commandOf(first);
    const result = committed(await executeStep(modules, request));
    const [r0, r1] = result.revisions;
    if (r0 === undefined || r1 === undefined) throw new Error('Expected two revisions.');
    return { request, result, r0, r1 };
  }

  const refuses = (request: StepRequest, raw: unknown, code: string, limits = DEFAULT_LIMITS) => {
    expect(checkStepResult(request, raw, limits, expected)).toMatchObject({
      ok: false,
      failure: { code },
    });
  };

  it('refuses results that do not have the shape of the contract', async () => {
    const { request, result, r0, r1 } = await good();
    refuses(request, { ...result, extra: true }, 'INVALID_RESULT');
    refuses(request, { ...result, contractVersion: 2 }, 'INVALID_RESULT');
    refuses(request, { ...result, outcome: 'maybe' }, 'INVALID_RESULT');
    refuses(request, null, 'INVALID_RESULT');
    refuses(request, { toJSON: () => undefined }, 'INVALID_RESULT');
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    // A cycle never ends, so it passes any depth.
    refuses(request, cyclic, 'EXECUTION_LIMIT');
    const update = r0.updates[0];
    refuses(
      request,
      {
        ...result,
        revisions: [
          {
            ...r0,
            updates: [{ ...update, secret: 1 }, r0.updates[1]],
          },
          r1,
        ],
      },
      'INVALID_RESULT',
    );
  });

  it('refuses results that do not follow from the request', async () => {
    const { request, result, r0, r1 } = await good();
    const savedMatch = result.savedMatch;
    refuses(
      request,
      { ...result, savedMatch: { ...savedMatch, game: { ...savedMatch.game, id: 'other' } } },
      'INVALID_RESULT',
    );
    refuses(
      request,
      { ...result, savedMatch: { ...savedMatch, revision: savedMatch.revision + 1 } },
      'INVALID_RESULT',
    );
    refuses(request, { ...result, revisions: result.revisions.slice(1) }, 'INVALID_RESULT');
    refuses(request, { ...result, revisions: [...result.revisions].reverse() }, 'INVALID_RESULT');
    refuses(
      request,
      {
        ...result,
        revisions: [{ ...r0, updates: r0.updates.slice(0, 1) }, r1],
      },
      'INVALID_RESULT',
    );
    refuses(
      request,
      {
        contractVersion: 1,
        outcome: 'refused',
        source: 'rules',
        code: 'NOT_ACTIVE',
        message: '',
        revision: 5,
      },
      'INVALID_RESULT',
    );
    refuses(
      start(),
      {
        contractVersion: 1,
        outcome: 'refused',
        source: 'rules',
        code: 'NOT_ACTIVE',
        message: '',
        revision: 0,
      },
      'INVALID_RESULT',
    );
  });

  it('refuses results above the limits', async () => {
    const { request, result } = await good();
    refuses(request, result, 'EXECUTION_LIMIT', { ...DEFAULT_LIMITS, outputBytes: 100 });
    refuses(request, result, 'EXECUTION_LIMIT', { ...DEFAULT_LIMITS, maxDepth: 3 });
    refuses(request, result, 'EXECUTION_LIMIT', { ...DEFAULT_LIMITS, maxEvents: 0 });
    refuses(request, result, 'EXECUTION_LIMIT', { ...DEFAULT_LIMITS, maxAgentMoves: 0 });
    let deep: unknown = 1;
    for (let level = 0; level < 10_000; level++) deep = [deep];
    refuses(request, { ...result, deep }, 'EXECUTION_LIMIT');
  });

  it('checks the size and shape of a request before it is sent', () => {
    expect(checkStepRequest(start(), DEFAULT_LIMITS).ok).toBe(true);
    expect(checkStepRequest(start(), { ...DEFAULT_LIMITS, inputBytes: 10 })).toMatchObject({
      ok: false,
      failure: { code: 'EXECUTION_LIMIT' },
    });
    expect(checkStepRequest({ ...start(), kind: 'undo' }, DEFAULT_LIMITS).ok).toBe(false);
  });

  it('counts the bytes of UTF-8 JSON', () => {
    expect(jsonBytes('a')).toBe(3);
    expect(jsonBytes('é')).toBe(4);
    expect(jsonBytes('€')).toBe(5);
    expect(jsonBytes('🎲')).toBe(6);
    expect(jsonBytes(undefined)).toBeNull();
  });
});
