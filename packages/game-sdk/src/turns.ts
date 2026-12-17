import { invalidArgument } from './errors.js';
import type { PlayerId } from './player.js';

/** Whose turn it is. Games can keep this plain data in their state. */
export interface TurnOrder {
  /** All players in seat order. */
  readonly players: readonly PlayerId[];
  readonly current: PlayerId;
  /** The player who started this round. */
  readonly first: PlayerId;
  readonly direction: 'forward' | 'backward';
  /** Starts at 1. */
  readonly round: number;
}

/**
 * Returns the player who sits a number of seats after the given player. After the last seat, it
 * continues with the first one, so -1 is the previous player.
 */
export function getPlayerAfter(
  players: readonly PlayerId[],
  playerId: PlayerId,
  seats = 1,
): PlayerId {
  const start = players.indexOf(playerId);
  const count = players.length;
  const found = start === -1 ? undefined : players[(((start + seats) % count) + count) % count];
  if (found === undefined) {
    throw invalidArgument(`Cannot find the seat ${seats} after the player "${playerId}".`);
  }
  return found;
}

/** Starts the first round. Without a given player, the first seat begins. */
export function createTurnOrder(
  players: readonly PlayerId[],
  first: PlayerId | undefined = players[0],
): TurnOrder {
  if (first === undefined || !players.includes(first)) {
    throw invalidArgument('The first player must be one of the players.');
  }
  return { players, current: first, first, direction: 'forward', round: 1 };
}

/**
 * Passes the turn to the next player.
 *
 * A new round begins when the turn reaches or passes the seat of the round's first player. Players
 * for whom `isSkipped` returns true get no turn, for example because they are out of the game. To
 * skip the next player once, call this function twice.
 */
export function nextTurn(
  order: TurnOrder,
  isSkipped: (playerId: PlayerId) => boolean = () => false,
): TurnOrder {
  const { players, first, direction } = order;
  const step = direction === 'forward' ? 1 : -1;
  const start = players.indexOf(order.current);
  let round = order.round;

  for (let distance = 1; distance <= players.length; distance++) {
    const seat = (start + step * distance + players.length) % players.length;
    const candidate = players[seat];
    if (candidate === undefined) break;
    if (candidate === first) round++;
    if (!isSkipped(candidate)) return { ...order, current: candidate, round };
  }
  throw invalidArgument('No player can take the next turn.');
}

/** Changes the direction of play. The current player stays the same. */
export function reverseTurns(order: TurnOrder): TurnOrder {
  return { ...order, direction: order.direction === 'forward' ? 'backward' : 'forward' };
}

/** Starts a new round with the given player, such as the winner of the last trick. */
export function startRound(order: TurnOrder, first: PlayerId): TurnOrder {
  if (!order.players.includes(first)) {
    throw invalidArgument('The first player must be one of the players.');
  }
  return { ...order, current: first, first, round: order.round + 1 };
}
