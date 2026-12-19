import type { GameEvent } from './game-definition.js';
import type { PlayerId } from './player.js';

/** What `describeEvent` knows besides the event. */
export interface EventContext {
  /** The player who reads the log. */
  readonly playerId: PlayerId;
  readonly names: Readonly<Record<PlayerId, string>>;
}

/**
 * Describes an event in one short sentence for the log of moves, such as "Ana played Escort face up
 * in Sky", or returns `null` to leave it out of the log.
 *
 * A game exports it as `describeEvent` next to its rules, so that the Studio and every renderer use
 * the same words. It receives only the reader's own version of the event, so it cannot tell a
 * secret. Without it, the log uses `describeEventByDefault`.
 */
export type DescribeEvent<Event extends GameEvent = GameEvent> = (
  event: Event,
  context: EventContext,
) => string | null;

/**
 * Describes an event by its type, such as "Ana: card played" for
 * `{ type: 'CARD_PLAYED', playerId: 'ana' }`. A player in the field `playerId` or `player` comes
 * first.
 */
export function describeEventByDefault(event: GameEvent, { names }: EventContext): string {
  const words = event.type.toLowerCase().replaceAll('_', ' ');
  const record: Readonly<Record<string, unknown>> = { ...event };
  const player = [record.playerId, record.player].find(
    (value): value is string => typeof value === 'string' && value in names,
  );
  const text = `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
  return player === undefined ? text : `${names[player] ?? player}: ${words}`;
}
