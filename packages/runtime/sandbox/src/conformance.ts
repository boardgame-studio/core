import type { PlayerId } from '@boardgame-studio/sdk';
import { canonicalJson } from './canonical.js';
import { checkStepResult, type ExpectedGame } from './check.js';
import { checkDescription, describeBundle } from './describe.js';
import { executeStepSafely, type BundleModules } from './execute.js';
import { DEFAULT_LIMITS, type ExecutionLimits } from './limits.js';
import {
  SANDBOX_CONTRACT_VERSION,
  type StepOutcome,
  type StepRequest,
  type StepResult,
} from './messages.js';
import type { BundleSource, GameExecutionProvider } from './provider.js';
import { reportMatch } from './report.js';

/** One match that every provider must play the same way. */
export interface ConformanceCase {
  readonly name: string;
  readonly bundle: BundleSource;
  readonly game: ExpectedGame;
  readonly setup: {
    readonly players: readonly PlayerId[];
    readonly seed: string;
    readonly options?: unknown;
    /** With undo allowed, the probe's undo is committed rather than refused. */
    readonly allowUndo?: boolean;
  };
  /**
   * The seats that server bots play, with the ID of the bot. The other seats play a
   * fixed script: at each revision, the action at `revision % actions.length`.
   */
  readonly bots: Readonly<Record<PlayerId, string>>;
  /** Stops a match that does not end. The default is 300 steps. */
  readonly maxSteps?: number;
}

/** Everything a provider returned for a case, as canonical JSON, one entry per step. */
export type Transcript = readonly string[];

export interface ConformanceFailure {
  readonly case: string;
  readonly message: string;
}

export interface ConformanceReport {
  readonly ok: boolean;
  readonly failures: readonly ConformanceFailure[];
}

export interface ConformanceOptions {
  /** The provider under test. */
  readonly provider: GameExecutionProvider;
  /** The provider whose results are right, such as an in-process provider. */
  readonly reference: GameExecutionProvider;
  readonly cases: readonly ConformanceCase[];
  readonly limits?: ExecutionLimits;
}

/**
 * Checks that a provider plays every case byte for byte as the reference does. It plays each case
 * twice on the provider, the second time after all other cases, so that a game that keeps data in
 * module globals between steps gives another transcript and fails. Every committed step must also
 * pass `checkStepResult`.
 */
export async function checkConformance({
  provider,
  reference,
  cases,
  limits = DEFAULT_LIMITS,
}: ConformanceOptions): Promise<ConformanceReport> {
  const failures: ConformanceFailure[] = [];
  const first = new Map<string, Transcript>();
  for (const item of cases) {
    const described = await provider.describe(item.bundle, limits);
    const known = await reference.describe(item.bundle, limits);
    if (canonicalJson(described) !== canonicalJson(known)) {
      failures.push({ case: item.name, message: 'It describes the game in another way.' });
    } else if (described.ok) {
      const checked = checkDescription(described.description, limits, item.game);
      if (!checked.ok) failures.push({ case: item.name, message: checked.failure.message });
    }
    const expected = await playCase(reference, item, limits);
    const actual = await playCase(provider, item, limits, (message) =>
      failures.push({ case: item.name, message }),
    );
    first.set(item.name, actual);
    const difference = compare(expected, actual);
    if (difference !== null) {
      failures.push({ case: item.name, message: `It differs from the reference ${difference}` });
    }
  }
  for (const item of [...cases].reverse()) {
    const again = await playCase(provider, item, limits);
    const difference = compare(first.get(item.name) ?? [], again);
    if (difference !== null) {
      failures.push({
        case: item.name,
        message: `A second run on the same provider differs ${difference}. Does the game keep data in module globals?`,
      });
    }
  }
  return { ok: failures.length === 0, failures };
}

/**
 * Plays one case on a provider: the start, the scripted commands and the server bots, and after
 * the first move three requests that must be refused (a stale revision, an unknown command, a
 * repeated command ID) and an undo, refused unless the case allows undo. Returns the transcript.
 */
export async function playCase(
  provider: GameExecutionProvider,
  item: ConformanceCase,
  limits: ExecutionLimits = DEFAULT_LIMITS,
  report: (message: string) => void = () => undefined,
): Promise<Transcript> {
  const transcript: string[] = [];
  const { bots, setup, bundle, game, maxSteps = 300 } = item;
  const base = { contractVersion: SANDBOX_CONTRACT_VERSION, bots: { ...bots } } as const;
  const run = async (request: StepRequest): Promise<StepOutcome> => {
    const outcome = await provider.step(bundle, request, limits);
    transcript.push(canonicalJson(outcome));
    if (outcome.ok) {
      const checked = checkStepResult(request, outcome.result, limits, game);
      if (!checked.ok) report(`Step ${String(transcript.length)}: ${checked.failure.message}`);
    }
    return outcome;
  };

  let request: StepRequest = {
    ...base,
    kind: 'start',
    setup: { ...setup, players: [...setup.players] },
  };
  let outcome = await run(request);
  let probed = false;
  for (let step = 1; step < maxSteps; step++) {
    const committed = committedOf(outcome);
    if (committed === null) break;
    const last = committed.revisions.at(-1)?.updates[0];
    if (last?.result !== null) break;
    const { savedMatch } = committed;
    const seat = last.activePlayers.find((playerId) => !(playerId in bots));
    if (seat === undefined) {
      request = { ...base, kind: 'continue', savedMatch };
      outcome = await run(request);
      continue;
    }
    const update = committed.revisions.at(-1)?.updates.find(({ playerId }) => playerId === seat);
    const actions = update?.actions ?? [];
    if (actions.length === 0) {
      report(`"${seat}" must act at revision ${String(savedMatch.revision)}, but has no actions.`);
      break;
    }
    const command = actions[savedMatch.revision % actions.length];
    const commandId = `conformance-${String(savedMatch.revision)}`;
    const commandRequest = {
      ...base,
      kind: 'command' as const,
      savedMatch,
      playerId: seat,
      command,
      commandId,
      expectedRevision: savedMatch.revision,
    };
    const probe = !probed && savedMatch.revision > 0;
    if (probe) {
      probed = true;
      await run({
        ...commandRequest,
        expectedRevision: savedMatch.revision + 1,
        commandId: 'stale',
      });
      await run({ ...commandRequest, command: { type: '__conformance__' }, commandId: 'unknown' });
    }
    request = commandRequest;
    outcome = await run(request);
    const next = committedOf(outcome);
    if (probe && next !== null) {
      // The same command again, on the new match, must be found in its history.
      const { savedMatch: after } = next;
      await run({ ...commandRequest, savedMatch: after, expectedRevision: after.revision });
      // An undo on the side: the match goes on from `after`, whatever it gives.
      await run({ ...base, kind: 'undo', savedMatch: after });
    }
  }
  return transcript;
}

/**
 * A provider that runs steps in this process, without a sandbox. It is right by definition, so the
 * conformance suite uses it as the reference. Never use it for code you do not trust.
 */
export function createInProcessProvider(
  load: (bundle: BundleSource) => Promise<BundleModules>,
): GameExecutionProvider {
  const loaded = new Map<string, Promise<BundleModules>>();
  const modulesOf = (bundle: BundleSource) => {
    const modules = loaded.get(bundle.contentHash) ?? load(bundle);
    loaded.set(bundle.contentHash, modules);
    return modules;
  };
  return {
    name: 'in-process',
    async describe(bundle) {
      return throughJson(await describeBundle(await modulesOf(bundle)));
    },
    async report(bundle, request) {
      return throughJson(await reportMatch(await modulesOf(bundle), request));
    },
    async step(bundle, request, limits) {
      return throughJson(await executeStepSafely(await modulesOf(bundle), request, limits));
    },
  };
}

/** As a real provider's result, which leaves its sandbox as text. */
const throughJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function committedOf(outcome: StepOutcome): Extract<StepResult, { outcome: 'committed' }> | null {
  return outcome.ok && outcome.result.outcome === 'committed' ? outcome.result : null;
}

/** Where two transcripts first differ, in words, or `null` when they are the same. */
function compare(expected: Transcript, actual: Transcript): string | null {
  const length = Math.max(expected.length, actual.length);
  for (let index = 0; index < length; index++) {
    const a = expected[index];
    const b = actual[index];
    if (a === b) continue;
    if (a === undefined || b === undefined) {
      return `in length: ${String(expected.length)} steps against ${String(actual.length)}.`;
    }
    let at = 0;
    while (at < a.length && a[at] === b[at]) at++;
    const from = Math.max(0, at - 40);
    return `at step ${String(index + 1)}: …${a.slice(from, at + 40)}… against …${b.slice(from, at + 40)}…`;
  }
  return null;
}
