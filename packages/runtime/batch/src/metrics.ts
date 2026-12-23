import type { MetricDescription } from '@boardgame-studio/sdk';

/** What a report says about each of its metrics, so that its numbers stay readable later. */
export interface MetricInfo {
  readonly id: string;
  readonly name: string;
  /** Reports compare a metric only when its versions are equal. */
  readonly version: number;
  readonly description: string;
  /** `platform` metrics exist for every game. The IDs of the others start with `game.`. */
  readonly source: 'platform' | 'game';
  /** What one number belongs to, or `share` for a rate over all matches. */
  readonly per: 'match' | 'player' | 'share';
  /** Yes or no is a `flag`, and one of a list of words is a `word`. */
  readonly kind: 'number' | 'flag' | 'word';
  /** What a `word` can be. */
  readonly words?: string[] | undefined;
  /** Whether the number is followed through the match. */
  readonly timeline?: boolean | undefined;
  /** Which number is good for a player. */
  readonly best?: 'highest' | 'lowest' | undefined;
}

const platform = (
  id: string,
  per: MetricInfo['per'],
  name: string,
  description: string,
): MetricInfo => ({ id, name, version: 1, description, source: 'platform', per, kind: 'number' });

/** Increase a version when the same matches would give other numbers. */
export const PLATFORM_METRICS: readonly MetricInfo[] = [
  platform(
    'win-rate',
    'share',
    'Win rate',
    'The share of finished matches that a seat or a bot won. A shared win counts for every winner, so the rates can add up to more than 100%. The range has a confidence of 95% (Wilson).',
  ),
  platform(
    'endings',
    'share',
    'How matches end',
    'Finished with a winner, finished without one (a draw, or everybody lost), stopped at the limit of commands, or failed.',
  ),
  platform(
    'refusals',
    'share',
    'Refused commands',
    'The share of matches that failed because a bot sent a command that the rules refuse.',
  ),
  platform(
    'actions',
    'share',
    'Use of actions',
    'The share of all commands that have each type, in finished matches.',
  ),
  platform(
    'events',
    'share',
    'Events',
    'How often each type of event happens in a finished match, on average.',
  ),
  platform('commands', 'match', 'Commands', 'The number of commands in a finished match.'),
  platform(
    'turns',
    'match',
    'Turns',
    'The number of turns in a finished match. A turn is a row of commands of one player. It says nothing about the time that people need.',
  ),
  platform(
    'margin',
    'match',
    'Margin',
    'How far the score of the winner is from the closest player who did not win, for games with scores.',
  ),
  platform('score', 'player', 'Score', 'The score of a player at the end, for games with scores.'),
  platform(
    'choices',
    'player',
    'Choices',
    'The average number of legal actions that a player had at a decision, for games that list them.',
  ),
  platform(
    'forced',
    'player',
    'Forced decisions',
    'The percentage of decisions of a player with a single legal action, for games that list them.',
  ),
];

export const gameMetricId = (id: string): string => `game.${id}`;

/** The metrics that a report shows: those of every game, and those that a game tracks. */
export function describeMetrics(metrics: readonly MetricDescription[] = []): MetricInfo[] {
  return [
    ...PLATFORM_METRICS,
    ...metrics.map((metric): MetricInfo => ({
      id: gameMetricId(metric.id),
      name: metric.name,
      version: metric.version ?? 1,
      description: metric.description,
      source: 'game',
      per: metric.perPlayer === true ? 'player' : 'match',
      kind: metric.kind ?? 'number',
      ...(metric.words ? { words: [...metric.words] } : {}),
      ...(metric.timeline === true ? { timeline: true } : {}),
      ...(metric.best ? { best: metric.best } : {}),
    })),
  ];
}
