import type { SimulationReport } from './format.js';

type Match = SimulationReport['matches'][number];

/** Why a match is worth a look. */
export type KeyMatchReason = 'quickest' | 'longest' | 'closest' | 'clearest';

export interface KeyMatch {
  /** One match can be the quickest and the closest. */
  readonly reasons: readonly KeyMatchReason[];
  readonly match: Match;
  /** How far the winner is from the next player, or `null` without scores. */
  readonly gap: number | null;
}

/**
 * The matches at the ends of the scale, which say the most about a game: by their turns, and by how
 * far the winner is from the next player. The first one counts when several are equal.
 */
export function findKeyMatches(matches: readonly Match[]): KeyMatch[] {
  const finished = matches.filter(({ winners, failure }) => winners !== null && failure === null);
  const extremes: [KeyMatchReason, Match | null][] = [
    ['quickest', findExtreme(finished, ({ turns }) => turns, -1)],
    ['longest', findExtreme(finished, ({ turns }) => turns, 1)],
    ['closest', findExtreme(finished, gapOf, -1)],
    ['clearest', findExtreme(finished, gapOf, 1)],
  ];
  const found = new Map<Match, KeyMatchReason[]>();
  for (const [reason, match] of extremes) {
    if (match) found.set(match, [...(found.get(match) ?? []), reason]);
  }
  return [...found].map(([match, reasons]) => ({ reasons, match, gap: gapOf(match) }));
}

function findExtreme(
  matches: readonly Match[],
  valueOf: (match: Match) => number | null,
  sign: 1 | -1,
): Match | null {
  let found: { match: Match; value: number } | null = null;
  for (const match of matches) {
    const value = valueOf(match);
    if (value === null || (found && sign * value <= sign * found.value)) continue;
    found = { match, value };
  }
  return found?.match ?? null;
}

/** The fewest points can win, so it compares the winner with the others and not the best scores. */
function gapOf({ scores, winners }: Match): number | null {
  const known = (scores ?? []).flatMap((score, seat) => (score === null ? [] : [{ score, seat }]));
  const winner = known.find(({ seat }) => winners?.includes(seat));
  const others = known.filter(({ seat }) => !winners?.includes(seat));
  if (!winner || others.length === 0) return null;
  return Math.min(...others.map(({ score }) => Math.abs(score - winner.score)));
}
