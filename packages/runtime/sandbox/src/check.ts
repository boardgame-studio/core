import { SPECTATOR_ID, z } from '@boardgame-studio/sdk';
import type { ExecutionLimits } from './limits.js';
import {
  stepRequestSchema,
  stepResultSchema,
  type StepFailure,
  type StepOutcome,
  type StepRequest,
  type StepResult,
} from './messages.js';

/** What the trusted side knows about the bundle, from its checked manifest. */
export interface ExpectedGame {
  readonly id: string;
  readonly version: number;
}

/**
 * Checks a request before the trusted side sends it: its shape and its size. Returns the request,
 * or the failure to report.
 */
export function checkStepRequest(
  input: unknown,
  limits: ExecutionLimits,
):
  | { readonly ok: true; readonly request: StepRequest }
  | { readonly ok: false; readonly failure: StepFailure } {
  const size = jsonBytes(input);
  if (size === null || size > limits.inputBytes) {
    return fail(
      'EXECUTION_LIMIT',
      `The request has ${String(size)} bytes, above ${String(limits.inputBytes)}.`,
    );
  }
  const parsed = stepRequestSchema.safeParse(input);
  if (!parsed.success)
    return fail(
      'INVALID_RESULT',
      `The request does not fit the contract: ${z.prettifyError(parsed.error)}`,
    );
  return { ok: true, request: parsed.data };
}

/**
 * What the trusted side checks before it commits a step's result. It runs no game code. A result
 * that passes has the shape of the contract, stays within the limits, and follows from the request:
 * the same game and players, and revisions that count up from where the match was.
 *
 * `raw` is what came out of the sandbox, untouched.
 */
export function checkStepResult(
  request: StepRequest,
  raw: unknown,
  limits: ExecutionLimits,
  game: ExpectedGame,
): StepOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const parsed = stepResultSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(
      'INVALID_RESULT',
      `The result does not fit the contract: ${z.prettifyError(parsed.error)}`,
    );
  }
  const result = parsed.data;
  const before = request.kind === 'start' ? 0 : request.savedMatch.revision;
  const players = request.kind === 'start' ? request.setup.players : null;

  if (result.outcome === 'refused') {
    const repeated = result.code === 'DUPLICATE_COMMAND' && result.revision <= before;
    if (result.revision !== before && !repeated) {
      return fail(
        'INVALID_RESULT',
        `A refusal must leave the match at revision ${String(before)}.`,
      );
    }
    if (request.kind === 'start') return fail('INVALID_RESULT', 'A match cannot refuse to start.');
    return { ok: true, result: result as StepResult };
  }

  const { savedMatch, revisions, botMoves } = result;
  if (savedMatch.game.id !== game.id || savedMatch.game.version !== game.version) {
    return fail(
      'INVALID_RESULT',
      `The result is a match of "${savedMatch.game.id}" version ${String(savedMatch.game.version)}, not of "${game.id}" version ${String(game.version)}.`,
    );
  }
  if (players !== null && !sameList(savedMatch.players, players)) {
    return fail('INVALID_RESULT', 'The result has other players than the request.');
  }
  const first = request.kind === 'start' ? 0 : before + 1;
  const counted = revisions.every((item, index) => item.revision === first + index);
  const last = revisions.at(-1)?.revision;
  if (
    !counted ||
    last !== savedMatch.revision ||
    savedMatch.history.length !== savedMatch.revision
  ) {
    return fail(
      'INVALID_RESULT',
      `The revisions must count up from ${String(first)} to the saved revision.`,
    );
  }
  if (request.kind !== 'start' && savedMatch.revision <= before) {
    return fail('INVALID_RESULT', 'The result does not move the match forward.');
  }
  if (
    request.kind === 'undo' &&
    (revisions.length !== 1 || savedMatch.history.at(-1)?.kind !== 'undo' || botMoves !== 0)
  ) {
    return fail(
      'INVALID_RESULT',
      'An undo makes one revision, ends the history with an undo, and lets no bot move.',
    );
  }
  if (
    request.kind === 'continue' &&
    request.fallback === true &&
    (revisions.length !== 1 || botMoves !== 1)
  ) {
    return fail('INVALID_RESULT', 'A fallback plays exactly one move.');
  }
  for (const { revision, updates, spectator } of revisions) {
    if (
      spectator !== undefined &&
      (spectator.playerId !== SPECTATOR_ID ||
        spectator.revision !== revision ||
        spectator.actions.length > 0)
    ) {
      return fail(
        'INVALID_RESULT',
        `The update of the spectators at revision ${String(revision)} is not theirs.`,
      );
    }
    const seats = updates.map(({ playerId }) => playerId);
    if (
      !sameList(seats, savedMatch.players) ||
      updates.some((item) => item.revision !== revision)
    ) {
      return fail(
        'INVALID_RESULT',
        `Revision ${String(revision)} needs one update for each player.`,
      );
    }
  }
  const events = savedMatch.history
    .slice(before)
    .reduce((sum, entry) => sum + (entry.events?.length ?? 0), 0);
  if (events > limits.maxEvents) {
    return fail(
      'EXECUTION_LIMIT',
      `The step made ${String(events)} events, above ${String(limits.maxEvents)}.`,
    );
  }
  if (botMoves > limits.maxBotMoves) {
    return fail(
      'EXECUTION_LIMIT',
      `Server bots made ${String(botMoves)} moves, above ${String(limits.maxBotMoves)}.`,
    );
  }
  // The saved match is checked here only as far as the trusted side needs it. The engine checks all
  // of it inside the sandbox, when the next step restores it.
  return { ok: true, result: result as unknown as StepResult };
}

/** The failure of a result that is too deep, too large, or not JSON; `null` when it is none. */
export function checkSize(
  raw: unknown,
  limits: ExecutionLimits,
): { readonly ok: false; readonly failure: StepFailure } | null {
  // Depth first: a value nested deeply enough makes JSON.stringify itself overflow.
  if (depthOf(raw, limits.maxDepth) > limits.maxDepth) {
    return fail(
      'EXECUTION_LIMIT',
      `The result nests deeper than ${String(limits.maxDepth)} levels.`,
    );
  }
  const size = jsonBytes(raw);
  if (size === null) return fail('INVALID_RESULT', 'The result is not plain JSON data.');
  if (size > limits.outputBytes) {
    return fail(
      'EXECUTION_LIMIT',
      `The result has ${String(size)} bytes, above ${String(limits.outputBytes)}.`,
    );
  }
  return null;
}

/**
 * The size of a value as UTF-8 JSON, or `null` when it is not JSON at all. It counts by hand, so it
 * needs neither `TextEncoder` nor Node.js.
 */
export function jsonBytes(value: unknown): number | null {
  let text: unknown;
  try {
    // It returns `undefined` for a function or `undefined`, whatever its type says.
    text = JSON.stringify(value);
  } catch {
    return null;
  }
  if (typeof text !== 'string') return null;
  let bytes = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** How deeply a value nests, counting up to just past `stopAt`, without recursion. */
function depthOf(value: unknown, stopAt: number): number {
  let deepest = 0;
  const stack: [unknown, number][] = [[value, 1]];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const [item, depth] = next;
    if (typeof item !== 'object' || item === null) continue;
    deepest = Math.max(deepest, depth);
    if (deepest > stopAt) return deepest;
    for (const child of Object.values(item)) stack.push([child, depth + 1]);
  }
  return deepest;
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

export function fail(
  code: StepFailure['code'],
  message: string,
): { readonly ok: false; readonly failure: StepFailure } {
  return { ok: false, failure: { code, message } };
}
