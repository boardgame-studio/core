import {
  checkMatchReport,
  checkSize,
  failureOf,
  gameOf,
  metricsOf,
  type BundleModules,
  type ExecutionLimits,
  type ExpectedGame,
  type StepFailure,
} from '@boardgame-studio/runtime-sandbox';
import { findBots, PlatformError, z } from '@boardgame-studio/sdk';
import { planMatch, type Experiment } from './experiment.js';
import { runBatch, type MatchFailure, type MatchRecord } from './run-batch.js';

/** The version of this contract. A sandbox refuses a request of another version. */
export const PLAY_CONTRACT_VERSION = 1;

const count = z.int().min(0);

/** An experiment as a sandbox receives it. */
export const experimentSchema = z.strictObject({
  seed: z.string().min(1).max(200),
  matches: z.int().min(1),
  bots: z.array(z.string().min(1).max(100)).min(1).max(100),
  options: z.unknown().optional(),
  rotateSeats: z.boolean().optional(),
  maxCommands: count.optional(),
});

const playRequestSchema = z.strictObject({
  contractVersion: z.literal(PLAY_CONTRACT_VERSION),
  kind: z.literal('play'),
  experiment: experimentSchema,
  /** The first match, from 0, and how many. */
  from: count,
  count: z.int().min(1),
  /** Asks for the moves of each match that needs at most so many characters as JSON. */
  moveBytes: z.int().min(1).optional(),
});

/** Asks a sandbox to play some matches of an experiment, from their start to their end. */
export type PlayRequest = z.infer<typeof playRequestSchema>;

/** What a report needs of a match. The rest follows from the experiment. */
export type SimulatedMatch = Omit<MatchRecord, 'result'>;

export type PlayOutcome =
  | { readonly ok: true; readonly matches: readonly SimulatedMatch[] }
  | { readonly ok: false; readonly failure: StepFailure };

/**
 * Plays whole matches inside a sandbox. It runs game code, so it belongs inside the sandbox only. A
 * match that breaks is one of the matches, with its failure. The outcome is a failure when no match
 * could be played, such as for an unknown bot.
 *
 * It cannot see how long it takes: a sandbox may have no clock. The host stops it, and then asks for
 * fewer matches at once.
 */
export async function playInSandbox(modules: BundleModules, input: unknown): Promise<PlayOutcome> {
  try {
    const parsed = playRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new PlatformError('INVALID_ARGUMENT', 'The request to play does not fit the contract.');
    }
    const { experiment, from, count: wanted, moveBytes = 0 } = parsed.data;
    const range = { from, count: wanted, moveBytes };
    const game = {
      game: gameOf(modules),
      bots: findBots(modules.bots ?? { default: [] }),
      metrics: await metricsOf(modules),
    };
    const matches: SimulatedMatch[] = [];
    for await (const record of runBatch(game, toExperiment(experiment), range)) {
      const { index, seed, seats, commands, failure, report, moves } = record;
      matches.push({
        ...{ index, seed, seats, commands, failure, report },
        ...(moves === undefined ? {} : { moves }),
      });
    }
    return { ok: true, matches };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/** The moves of a match, as a sandbox gives them and as a host keeps them. */
export const movesSchema = z.array(z.tuple([count, z.unknown()]));

const outcomeSchema = z.array(
  z.looseObject({
    index: count,
    commands: count,
    failure: z.strictObject({ code: z.string().min(1).max(100), message: z.string() }).nullable(),
    report: z.unknown(),
    moves: movesSchema.optional(),
  }),
);
/** An error of a bot can have any length. The start says what went wrong. */
const MESSAGE_LENGTH = 2_000;

/**
 * What the trusted side checks before it keeps the matches: that they are the ones it asked for,
 * and that each report fits them. The seeds and the seats come from the experiment and not from the
 * sandbox. It runs no game code. `raw` is the list that the sandbox gave.
 */
export function checkMatches(
  { experiment, from, count: wanted, moveBytes }: PlayRequest,
  raw: unknown,
  limits: ExecutionLimits,
  game: ExpectedGame,
): PlayOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const parsed = outcomeSchema.safeParse(raw);
  if (!parsed.success) {
    return invalid(`The matches do not fit the contract: ${z.prettifyError(parsed.error)}`);
  }
  if (parsed.data.length !== wanted) {
    return invalid(
      `Expected ${String(wanted)} matches, but the sandbox gave ${String(parsed.data.length)}.`,
    );
  }
  const matches: SimulatedMatch[] = [];
  for (const [place, { index, commands, failure, report: given, moves }] of parsed.data.entries()) {
    if (index !== from + place) return invalid(`Match ${String(from + place)} is missing.`);
    const plan = planMatch(toExperiment(experiment), index);
    const checked =
      given === null
        ? null
        : checkMatchReport(
            given,
            { bots: plan.seats.map(({ bot }) => bot), maxCommands: commands },
            game,
          );
    if (checked?.ok === false) return checked;
    const report = checked?.report ?? null;
    if ((failure === null) !== (report?.failure === null)) {
      return invalid(`Match ${String(index)} does not say clearly whether it failed.`);
    }
    if (
      moves?.some(([seat]) => seat >= plan.seats.length) ||
      (moves?.length ?? commands) !== commands
    ) {
      return invalid(`Match ${String(index)} has other moves than its commands.`);
    }
    matches.push({
      ...plan,
      commands,
      failure: failure && { ...failure, message: failure.message.slice(0, MESSAGE_LENGTH) },
      report,
      ...(moves === undefined || moveBytes === undefined ? {} : { moves }),
    });
  }
  return { ok: true, matches };
}

/** A match that the host had to stop, such as at a time limit. It keeps its seed and its place. */
export function stoppedMatch(
  experiment: Experiment,
  index: number,
  failure: MatchFailure,
  commands = 0,
): SimulatedMatch {
  return { ...planMatch(experiment, index), commands, failure, report: null };
}

/** An optional field is missing in an `Experiment`, and never `undefined`. */
export function toExperiment({
  rotateSeats,
  maxCommands,
  ...experiment
}: PlayRequest['experiment']): Experiment {
  return {
    ...experiment,
    ...(rotateSeats === undefined ? {} : { rotateSeats }),
    ...(maxCommands === undefined ? {} : { maxCommands }),
  };
}

export function invalid(message: string): Extract<PlayOutcome, { ok: false }> {
  return { ok: false, failure: { code: 'INVALID_RESULT', message } };
}
