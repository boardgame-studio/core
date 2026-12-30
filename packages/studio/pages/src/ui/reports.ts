/** How a game's matches ran: `GET /games/<owner>/<game>/reports` (apps/api/src/reports). */

import type { ViewSection } from '@boardgame-studio/runtime-batch';

type Ending = 'finished' | 'abandoned' | 'stopped';

export interface Times {
  count: number;
  medianMs: number | null;
  p90Ms: number | null;
  longestMs: number | null;
}

export interface BotProblems {
  crashed: number;
  timedOut: number;
  illegal: number;
  /** Random legal moves, played when the bot failed. */
  fallbacks: number;
}

export interface RulesProblem {
  step: string;
  code: string;
  count: number;
}

export interface Summary {
  matches: number;
  endings: Record<Ending, number>;
  timeouts: number;
  turns: Times;
  bots: (BotProblems & { bot: string; times: Times })[];
  problems: RulesProblem[];
}

export interface PlayerReport {
  player: string;
  username: string | null;
  bot: string | null;
  times: Times;
  problems: BotProblems | null;
  /** The person left after so many moves, and this bot played on. */
  standIn?: { bot: string; after: number };
}

export interface Report {
  matchId: string;
  build: number;
  /** The designer tried a build, with bots or with others. */
  playtest: boolean;
  ending: Ending;
  startedAt: number;
  endedAt: number;
  /** The match can be watched again. */
  kept: boolean;
  moves: number;
  timeouts: number;
  problems: RulesProblem[];
  players: PlayerReport[];
  /** What the game says of the match, or `null` when it could not. */
  match: {
    /** The seats, from 0. `null` without a result. */
    winners: number[] | null;
    scores: (number | null)[] | null;
    turns: number;
    metrics: Record<string, { values: (number | boolean | string | null)[] }>;
    problems: { metric: string; message: string }[];
  } | null;
}

/** Whether the game chooses its charts with `analytics.json`, and why it could not. */
export interface ChartSettings {
  own: boolean;
  problem: string | null;
}

export interface GameReports {
  count: number;
  total: Summary;
  builds: (Summary & { build: number })[];
  /** The latest ones, newest first. */
  reports: Report[];
  /** The matches that the address of the page asks for. */
  selected: Summary;
  charts: ChartSettings & { matches: number; sections: ViewSection[] };
  metrics: { id: string; name: string }[];
}

const ENDINGS: Record<Ending, string> = {
  finished: 'Finished',
  abandoned: 'Not finished',
  stopped: 'Stopped',
};

export function endingName({ ending }: Pick<Report, 'ending'>): string {
  return ENDINGS[ending];
}

export function playerName(player: PlayerReport): string {
  if (player.bot !== null) return `${player.bot} (bot)`;
  const name = player.username ?? `Player ${player.player.slice(1)}`;
  return player.standIn === undefined ? name : `${name}, then ${player.standIn.bot} (bot)`;
}

/** How often its bots failed. */
export function botFailures(problems: readonly (BotProblems | null)[]): number {
  return problems.reduce(
    (sum, item) => sum + (item === null ? 0 : item.crashed + item.timedOut + item.illegal),
    0,
  );
}

export function errorCount(problems: readonly RulesProblem[]): number {
  return problems.reduce((sum, { count }) => sum + count, 0);
}
