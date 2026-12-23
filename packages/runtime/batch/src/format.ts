import { z } from '@boardgame-studio/sdk';

export const FORMAT = 'boardgame-studio/simulation';
export const FORMAT_VERSION = 1;

const count = z.int().min(0);
const share = z.number().min(0).max(1);
const nullable = z.number().nullable();

const winsSchema = z.object({
  played: count,
  wins: count,
  rate: share,
  /** The range of the rate, with a confidence of 95%. */
  low: share,
  high: share,
});
const distributionSchema = z.object({
  count,
  mean: z.number(),
  deviation: z.number(),
  min: z.number(),
  p5: z.number(),
  p25: z.number(),
  median: z.number(),
  p75: z.number(),
  p95: z.number(),
  max: z.number(),
  bins: z.array(count),
});
const groupSchema = z.object({
  mean: z.array(nullable),
  /** The middle half of the matches is between these two. */
  low: z.array(nullable),
  high: z.array(nullable),
});

/** The lists by seat and by bot have the order of the seats and of `Experiment.bots`. */
const summarySchema = z.object({
  matches: count,
  endings: z.object({ won: count, withoutWinner: count, unfinished: count, failed: count }),
  /** How many matches failed, by the code of the failure. */
  failures: z.record(z.string(), count),
  seats: z.array(winsSchema),
  bots: z.array(winsSchema),
  /** For each bot, its wins in each seat. */
  botsBySeat: z.array(z.array(winsSchema)),
  distributions: z.array(
    z.object({
      metric: z.string(),
      /** Bar `i` of each histogram starts at `start + i * step`. */
      start: z.number(),
      step: z.number(),
      all: distributionSchema.nullable(),
      /** Empty for a metric with one number for each match. */
      seats: z.array(distributionSchema.nullable()),
      bots: z.array(distributionSchema.nullable()),
    }),
  ),
  /** The metrics whose values are words. Yes and no count as words here. */
  words: z.array(
    z.object({
      metric: z.string(),
      rows: z.array(
        z.object({
          word: z.string(),
          count,
          share,
          /** Empty for a metric with one value for each match. */
          seats: z.array(count),
          bots: z.array(count),
          /** How often the players with this word won, for a metric with one value for each player. */
          wins: winsSchema.nullable(),
        }),
      ),
    }),
  ),
  /** Metrics that broke, and in how many matches. */
  problems: z.array(z.object({ metric: z.string(), message: z.string(), matches: count })),
  actions: z.array(
    z.object({
      type: z.string(),
      count,
      /** In how many matches somebody used it. */
      matches: count,
      seats: z.array(count),
      bots: z.array(count),
      /** How many in each tenth of a match. */
      parts: z.array(count),
      share,
      /** Its share of the commands of the winners, and of the others, in matches with both. */
      winnersShare: share,
      othersShare: share,
    }),
  ),
  /** The average number of legal actions in each tenth of a match. */
  choicesByPart: z.array(nullable),
  events: z.array(z.object({ type: z.string(), count, matches: count })),
  /** The metrics that a game follows through the match, at 0%, 5% and so on up to 100% of it. */
  timelines: z.array(
    z.object({
      metric: z.string(),
      all: groupSchema,
      seats: z.array(groupSchema),
      bots: z.array(groupSchema),
      /** How often the one player who is ahead at that point wins, for a metric with `best`. */
      leaderWins: z.array(z.object({ matches: count, rate: share }).nullable()).nullable(),
    }),
  ),
});

const matchSchema = z.object({
  index: count,
  seed: z.string(),
  commands: count,
  turns: count.nullable(),
  /** The winning seats from 0, or `null` when the match has no result. */
  winners: z.array(count).nullable(),
  scores: z.array(nullable).nullable(),
  failure: z.object({ code: z.string(), message: z.string() }).nullable(),
  /** The metrics of the game: one value, or one for each seat. */
  metrics: z.record(z.string(), z.array(z.union([z.number(), z.boolean(), z.string()]).nullable())),
});

const experimentSchema = z.object({
  seed: z.string(),
  matches: z.int().min(1),
  bots: z.array(z.string()),
  options: z.unknown().optional(),
  rotateSeats: z.boolean().optional(),
  maxCommands: count.optional(),
});

export const reportSchema = z.object({
  format: z.literal(FORMAT),
  formatVersion: z.literal(FORMAT_VERSION),
  engineVersion: z.string(),
  createdAt: z.iso.datetime(),
  /** How long the run took, in milliseconds. It depends on the computer. */
  duration: z.number().min(0),
  game: z.object({
    id: z.string(),
    name: z.string(),
    version: z.int(),
    /** The hash of the bundle. The rules and the bots are part of it. */
    contentHash: z.string().nullable(),
    /** The git commit of the game, when it is known. */
    commit: z.string().nullable(),
    /** Whether files had changes that are not in the commit. */
    hasChanges: z.boolean().nullable(),
  }),
  experiment: experimentSchema,
  /** The names of the bots, in the order of `experiment.bots`. */
  botNames: z.array(z.string()),
  /** Whether the run stopped before all matches were over. */
  cancelled: z.boolean(),
  metrics: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      version: z.int().min(1),
      description: z.string(),
      source: z.enum(['platform', 'game']),
      per: z.enum(['match', 'player', 'share']),
      kind: z.enum(['number', 'flag', 'word']),
      words: z.array(z.string()).optional(),
      timeline: z.boolean().optional(),
      best: z.enum(['highest', 'lowest']).optional(),
    }),
  ),
  summary: summarySchema,
  matches: z.array(matchSchema),
});

export type Group = z.infer<typeof groupSchema>;
export type Wins = z.infer<typeof winsSchema>;
export type Summary = z.infer<typeof summarySchema>;
/** One experiment with everything that is needed to read it, to repeat it, and to compare it. */
export type SimulationReport = z.infer<typeof reportSchema>;
