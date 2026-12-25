import {
  BOT_LIMITS,
  describeBots,
  describeGameMetrics,
  describeOptions,
  findBots,
  offerBots,
  PlatformError,
  teachGame,
  METRIC_LIMITS,
  z,
  type BotInfo,
  type MetricDescription,
} from '@boardgame-studio/sdk';
import { checkSize, fail, type ExpectedGame } from './check.js';
import { failureOf, gameOf, tutorialOf, type BundleModules } from './execute.js';
import type { ExecutionLimits } from './limits.js';
import { metricsOf } from './report.js';
import { SANDBOX_CONTRACT_VERSION, type StepFailure } from './messages.js';

/** What a host needs to offer a match of a game, from the game's own code. */
export interface GameDescription {
  readonly contractVersion: typeof SANDBOX_CONTRACT_VERSION;
  readonly game: ExpectedGame;
  /**
   * The bots that a person can choose for a seat, in the order of the game. The random player comes
   * last, in a game that lists its actions.
   */
  readonly bots: readonly BotInfo[];
  /** What the reports of the game track, in its order. */
  readonly metrics: readonly MetricDescription[];
  /** The options as JSON Schema, or `null` when the schema has no equivalent. */
  readonly optionsSchema: Readonly<Record<string, unknown>> | null;
  /** Whether the game says what a spectator sees, so that people can watch a match. */
  readonly spectators: boolean;
  /** How the tutorial of the game starts, or `null` when it has none. */
  readonly tutorial: TutorialInfo | null;
}

/** The learner has the first seat of a tutorial, and the bot has all the others. */
export interface TutorialInfo {
  readonly players: number;
  /** The ID of the bot. */
  readonly bot: string;
}

/** What a provider returns for a description. */
export type DescribeOutcome =
  | { readonly ok: true; readonly description: GameDescription }
  | { readonly ok: false; readonly failure: StepFailure };

const text = (max: number) => z.string().trim().min(1).max(max);

const descriptionSchema = z.strictObject({
  contractVersion: z.literal(SANDBOX_CONTRACT_VERSION),
  game: z.strictObject({ id: z.string(), version: z.int() }),
  bots: z
    .array(
      z.strictObject({
        id: text(BOT_LIMITS.id),
        name: text(BOT_LIMITS.name),
        description: text(BOT_LIMITS.description).nullable(),
      }),
    )
    // The random player can come after the bots of the game.
    .max(BOT_LIMITS.count + 1)
    .refine((bots) => new Set(bots.map(({ id }) => id)).size === bots.length, {
      error: 'Each bot needs its own ID.',
    }),
  metrics: z
    .array(
      z.strictObject({
        id: text(METRIC_LIMITS.name).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/),
        name: text(METRIC_LIMITS.name),
        description: text(METRIC_LIMITS.description),
        version: z.int().min(1),
        kind: z.enum(['number', 'flag', 'word']),
        perPlayer: z.boolean(),
        timeline: z.boolean().optional(),
        best: z.enum(['highest', 'lowest']).optional(),
        words: z.array(text(METRIC_LIMITS.word)).max(METRIC_LIMITS.words).optional(),
      }),
    )
    .max(METRIC_LIMITS.count)
    .refine((metrics) => new Set(metrics.map(({ id }) => id)).size === metrics.length, {
      error: 'Each metric needs its own ID.',
    }),
  optionsSchema: z.record(z.string(), z.unknown()).nullable(),
  spectators: z.boolean(),
  tutorial: z
    .strictObject({ players: z.int().min(1).max(100), bot: text(BOT_LIMITS.id) })
    .nullable(),
});

/**
 * Describes a game inside the sandbox: its bots, options, metrics and tutorial. It runs the game's modules, so it
 * belongs inside the sandbox only. An error of the game's code becomes an `EXECUTION_ERROR`.
 */
export async function describeBundle(modules: BundleModules): Promise<DescribeOutcome> {
  try {
    const definition = gameOf(modules);
    const { id, version, optionsSchema, spectators } = definition;
    const bots = describeBots(offerBots(definition, findBots(modules.bots ?? {})));
    return {
      ok: true,
      description: {
        contractVersion: SANDBOX_CONTRACT_VERSION,
        game: { id, version },
        bots,
        metrics: describeGameMetrics(await metricsOf(modules)),
        optionsSchema: describeOptions(optionsSchema),
        spectators: spectators !== undefined,
        tutorial: await describeTutorial(modules, bots),
      },
    };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

async function describeTutorial(
  modules: BundleModules,
  bots: readonly BotInfo[],
): Promise<TutorialInfo | null> {
  const tutorial = await tutorialOf(modules);
  if (tutorial === null) return null;
  const { players } = teachGame(gameOf(modules), tutorial);
  const bot = bots.find(({ id }) => tutorial.bot === undefined || id === tutorial.bot);
  if (bot === undefined) {
    throw new PlatformError(
      'UNKNOWN_BOT',
      `The tutorial needs the bot "${String(tutorial.bot)}", and the game does not have it.`,
    );
  }
  return { players: players.min, bot: bot.id };
}

/**
 * What the trusted side checks before it keeps a description: its shape, its limits, and that it is
 * of the game that the manifest names. It runs no game code. `raw` is what the sandbox gave.
 */
export function checkDescription(
  raw: unknown,
  limits: ExecutionLimits,
  game: ExpectedGame,
): DescribeOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const parsed = descriptionSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(
      'INVALID_RESULT',
      `The description does not fit the contract: ${z.prettifyError(parsed.error)}`,
    );
  }
  const { id, version } = parsed.data.game;
  if (id !== game.id || version !== game.version) {
    return fail(
      'INVALID_RESULT',
      `The description is of "${id}" version ${String(version)}, not of "${game.id}" version ${String(game.version)}.`,
    );
  }
  return { ok: true, description: parsed.data };
}
