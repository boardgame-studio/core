/**
 * What `describeTurn` reads from an update of the protocol. It says the same words as the DOM kit, so
 * that a game sounds the same in every client.
 */
export interface TurnInput {
  /** The player who looks. */
  readonly playerId: string;
  readonly activePlayers: readonly string[];
  readonly result: { readonly winners: readonly string[] } | null;
  readonly names: Readonly<Record<string, string>>;
}

/**
 * Says whose turn it is, or how the match ended, as the player who looks reads it: "Your turn.",
 * "Boris plays.", "Ana and Boris play.", "You win!", "Ana wins.", "Ana and Boris win." or "A draw.".
 */
export function describeTurn({ playerId, activePlayers, result, names }: TurnInput): string {
  const name = (id: string) => names[id] ?? id;
  const list = (ids: readonly string[]) =>
    ids.length < 2
      ? ids.map(name).join('')
      : `${ids.slice(0, -1).map(name).join(', ')} and ${name(ids.at(-1) ?? '')}`;
  if (result) {
    if (result.winners.length === 0) return 'A draw.';
    if (result.winners.length === 1 && result.winners[0] === playerId) return 'You win!';
    const others = result.winners.filter((id) => id !== playerId);
    const who = result.winners.includes(playerId) ? ['you', ...others] : others;
    const text = who.length < 2 ? name(who[0] ?? '') : list(who).replace(/^you/, 'You');
    return `${text} ${who.length === 1 ? 'wins' : 'win'}.`;
  }
  if (activePlayers.length === 0) return '';
  if (activePlayers.includes(playerId)) return 'Your turn.';
  return `${list(activePlayers)} ${activePlayers.length === 1 ? 'plays' : 'play'}.`;
}
