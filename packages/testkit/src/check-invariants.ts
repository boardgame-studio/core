import type { GameCommand, GameDefinition, GameEvent, PlayerId } from '@boardgame-studio/game-sdk';
import { generateSteps, type GeneratedMatches } from './generated-matches.js';

/**
 * Rules about the state that are always true, named by what they say, such as "there are 52 cards".
 *
 * Each function returns whether the rule holds.
 */
export type Invariants<State> = Readonly<
  Record<string, (state: State, players: readonly PlayerId[]) => boolean>
>;

/** Plays generated matches and checks the invariants at the start and after every command. */
export function checkInvariants<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    invariants,
    ...generated
  }: { readonly invariants: Invariants<State> } & GeneratedMatches<View, Command>,
): void {
  for (const step of generateSteps(game, generated)) findBrokenInvariant(step, invariants);
}

export function findBrokenInvariant<State>(
  {
    session,
    fail,
  }: {
    readonly session: { readonly state: State; readonly players: readonly PlayerId[] };
    readonly fail: (problem: string) => Error;
  },
  invariants: Invariants<State>,
): void {
  for (const [name, holds] of Object.entries(invariants)) {
    if (!holds(session.state, session.players)) throw fail(`This is not true anymore: ${name}.`);
  }
}
