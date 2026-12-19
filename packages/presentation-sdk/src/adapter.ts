import {
  PlatformError,
  type GameCommand,
  type GameEvent,
  type GameResult,
  type PlayerId,
} from '@boardgame-studio/game-sdk';
import {
  findModelProblems,
  PRESENTATION_VERSION,
  type GamePresentationModel,
  type InteractionIntent,
  type PresentationEffect,
  type Size,
} from '@boardgame-studio/presentation-contract';

/** Everything that an adapter knows. It contains only what the player may see. */
export interface PresentationInput<View, Command, Interaction> {
  /** The player who looks at the picture. */
  readonly playerId: PlayerId;
  readonly view: View;
  /** The commands that the player can send now. */
  readonly actions: readonly Command[];
  /** The choice in progress, such as three marked cards. */
  readonly interaction: Interaction;
  /** A command that was sent, while its answer is not here yet. */
  readonly pendingCommand: Command | null;
  readonly activePlayers: readonly PlayerId[];
  /** The result of a finished match, or `null`. */
  readonly result: GameResult | null;
  /** The name to show for each player. */
  readonly names: Readonly<Record<PlayerId, string>>;
  /** The size of the screen. `getScreenSize` tells small and large screens apart. */
  readonly screen: Size;
}

/** The picture, without the version and the revision, which `buildModel` adds. */
export type PresentationScene = Pick<GamePresentationModel, 'world' | 'screen'>;

/** What an intent means: a command for the game, another choice in progress, or nothing. */
export type IntentOutcome<Command, Interaction> =
  { readonly command: Command } | { readonly interaction: Interaction } | null;

/**
 * Connects one game with every renderer. It turns the player's view into a picture, and the
 * player's actions into commands.
 *
 * All functions are pure. The adapter never receives the game's state, so it cannot show a secret.
 * The interaction is plain JSON data that belongs to the adapter. It stays on the player's device.
 */
export interface GamePresentationAdapter<
  View,
  Command extends GameCommand,
  Event extends GameEvent,
  Interaction,
> {
  readonly initialInteraction: Interaction;

  /**
   * Returns the choice in progress after the match has changed. Keep only what is still possible.
   *
   * Without this function, every change of the match resets the choice. A game in which several
   * players act at the same time needs it, because the moves of the others arrive in between.
   */
  updateInteraction?(input: PresentationInput<View, Command, Interaction>): Interaction;

  buildScene(input: PresentationInput<View, Command, Interaction>): PresentationScene;

  /** It is called only for an intent that the current picture offers. */
  mapIntent(
    intent: InteractionIntent,
    input: PresentationInput<View, Command, Interaction>,
  ): IntentOutcome<Command, Interaction>;

  /**
   * Returns an animation for something that happened, or `null` to show the new picture at once.
   *
   * It receives only the player's own version of the events.
   */
  mapEvents?(
    events: readonly Event[],
    change: {
      readonly previous: GamePresentationModel;
      readonly next: GamePresentationModel;
      readonly input: PresentationInput<View, Command, Interaction>;
    },
  ): PresentationEffect | null;

  /**
   * Describes an event in one short sentence for the log of moves, such as "Ana played Escort face
   * up in Sky", or returns `null` to leave it out of the log.
   *
   * It receives only the player's own version of the event, so it cannot tell a secret. Without
   * this function, the log uses `describeEventByDefault`.
   */
  describeEvent?(event: Event, context: EventContext): string | null;
}

/** What `describeEvent` knows besides the event. */
export interface EventContext {
  /** The player who reads the log. */
  readonly playerId: PlayerId;
  readonly names: Readonly<Record<PlayerId, string>>;
}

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

/** Builds the picture and checks it. Throws a `PlatformError` when the adapter has a mistake. */
export function buildModel<View, Command extends GameCommand, Event extends GameEvent, Interaction>(
  adapter: GamePresentationAdapter<View, Command, Event, Interaction>,
  input: PresentationInput<View, Command, Interaction>,
  revision: number,
): GamePresentationModel {
  const { world, screen } = adapter.buildScene(input);
  const model: GamePresentationModel = { version: PRESENTATION_VERSION, revision, world, screen };
  const problems = findModelProblems(model);
  if (problems.length > 0) {
    throw new PlatformError(
      'INVALID_PRESENTATION',
      `The adapter built a picture that is not valid:\n${problems.join('\n')}`,
    );
  }
  return model;
}
