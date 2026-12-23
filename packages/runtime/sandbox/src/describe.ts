import {
  BOT_LIMITS,
  describeBots,
  describeOptions,
  findBots,
  z,
  type BotInfo,
} from '@boardgame-studio/sdk';
import { checkSize, fail, type ExpectedGame } from './check.js';
import { failureOf, gameOf, type BundleModules } from './execute.js';
import type { ExecutionLimits } from './limits.js';
import { SANDBOX_CONTRACT_VERSION, type StepFailure } from './messages.js';

/** What a host needs to offer a match of a game, from the game's own code. */
export interface GameDescription {
  readonly contractVersion: typeof SANDBOX_CONTRACT_VERSION;
  readonly game: ExpectedGame;
  /** The bots that a seat can name in `bots` of a step request, in the order of the game. */
  readonly bots: readonly BotInfo[];
  /** The options as JSON Schema, or `null` when the schema has no equivalent. */
  readonly optionsSchema: Readonly<Record<string, unknown>> | null;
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
    .max(BOT_LIMITS.count)
    .refine((bots) => new Set(bots.map(({ id }) => id)).size === bots.length, {
      error: 'Each bot needs its own ID.',
    }),
  optionsSchema: z.record(z.string(), z.unknown()).nullable(),
});

/**
 * Describes a game inside the sandbox: its bots and its options. It runs the game's modules, so it
 * belongs inside the sandbox only. An error of the game's code becomes an `EXECUTION_ERROR`.
 */
export function describeBundle(modules: BundleModules): DescribeOutcome {
  try {
    const { id, version, optionsSchema } = gameOf(modules);
    return {
      ok: true,
      description: {
        contractVersion: SANDBOX_CONTRACT_VERSION,
        game: { id, version },
        bots: describeBots(findBots(modules.bots ?? {})),
        optionsSchema: describeOptions(optionsSchema),
      },
    };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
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
