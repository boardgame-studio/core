import {
  createRandom,
  SPECTATOR_ID,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
  type Random,
} from '@boardgame-studio/sdk';
import { findDifference, viewOf } from '@boardgame-studio/core-engine';
import { generateSteps, type GeneratedMatches, type Step } from './generated-matches.js';

/** Describes what a player must not learn. Give at least `secrets` or `changeSecrets`. */
export interface PrivacyRules<State, Event = unknown> {
  /**
   * Lists texts that the player must not find anywhere in their data, such as the cards in the
   * hands of the others. Leave out what the player already knows. Only whole words count, so `AS` is
   * found in `card-AS` but not in `PASS`.
   */
  readonly secrets?: (state: State, playerId: PlayerId) => readonly string[];
  /**
   * Lists texts that the player must not find in their version of an event.
   *
   * By default, these are the `secrets` after the command. Use this function when that is not
   * right, for example when an event shows a card that is dealt again at the same moment.
   */
  readonly eventSecrets?: (event: Event, playerId: PlayerId) => readonly string[];
  /**
   * Returns a state in which only things are different that the player cannot know, for example
   * after the hidden cards were dealt again. The player's data must then stay the same.
   *
   * This also finds secrets that are not texts, such as numbers.
   */
  readonly changeSecrets?: (state: State, playerId: PlayerId, random: Random) => State;
}

/**
 * Plays generated matches and checks that views, events, errors, and available actions do not
 * reveal a secret.
 *
 * It cannot prove that a game is safe. It finds only leaks of the secrets that the rules describe.
 */
export function checkPrivacy<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    secrets,
    eventSecrets,
    changeSecrets,
    ...generated
  }: PrivacyRules<State, Event> & GeneratedMatches<View, Command>,
): void {
  const checker = new PrivacyChecker(game, { secrets, eventSecrets, changeSecrets });
  for (const step of generateSteps(game, generated)) checker.check(step);
  checker.finish();
}

export class PrivacyChecker<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly #game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>;
  readonly #secrets: NonNullable<PrivacyRules<State>['secrets']>;
  readonly #eventSecrets: PrivacyRules<State, Event>['eventSecrets'];
  readonly #changeSecrets: PrivacyRules<State>['changeSecrets'];
  #foundSecrets = false;

  constructor(
    game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
    {
      secrets = () => [],
      eventSecrets,
      changeSecrets,
    }: {
      [Key in keyof PrivacyRules<State, Event>]: PrivacyRules<State, Event>[Key] | undefined;
    },
  ) {
    this.#game = game;
    this.#secrets = secrets;
    this.#eventSecrets = eventSecrets;
    this.#changeSecrets = changeSecrets;
  }

  check(step: Step<State, Command, Event, View, Options, PlayerEvent>): void {
    const { players } = step.session;
    for (const playerId of players) this.#checkViewer(step, playerId, [playerId]);
    // A spectator may know only what every player knows, so the secrets of all of them count.
    if (this.#game.spectators) this.#checkViewer(step, SPECTATOR_ID, players);
  }

  /** Fails when no check could have found anything. */
  finish(): void {
    if (!this.#foundSecrets) {
      throw new Error(
        'The privacy rules never described a secret, so this check could not find a leak.',
      );
    }
  }

  /** Checks that `viewer` learns nothing that is a secret for one of `players`. */
  #checkViewer(
    {
      session,
      events,
      probes,
      random,
      fail,
    }: Step<State, Command, Event, View, Options, PlayerEvent>,
    viewer: PlayerId,
    players: readonly PlayerId[],
  ): void {
    const { state } = session;
    const knowledge = this.#getKnowledge(state, viewer, probes);

    const secrets = players.flatMap((id) => this.#secrets(state, id));
    this.#foundSecrets ||= secrets.length > 0;
    const leak =
      findText(knowledge, secrets) ??
      this.#findEventLeak(session, events, viewer, players, secrets);
    if (leak) throw fail(`${viewer} can see the secret "${leak.secret}" in "${leak.path}".`);

    if (!this.#changeSecrets) return;
    for (const id of players) {
      const changed = this.#changeSecrets(state, id, random);
      if (!findDifference(state, changed, '')) continue;
      this.#foundSecrets = true;
      const after = this.#getKnowledge(changed, viewer, probes);
      const difference = findDifference(knowledge, after, '');
      if (difference) {
        throw fail(
          `${viewer} can see a secret in "${difference.path.slice(1)}". It changes from ${JSON.stringify(difference.expected)} to ${JSON.stringify(difference.actual)} when only secrets change.`,
        );
      }
    }
  }

  #findEventLeak(
    session: Step<State, Command, Event, View, Options, PlayerEvent>['session'],
    events: readonly Event[],
    viewer: PlayerId,
    players: readonly PlayerId[],
    secrets: readonly string[],
  ) {
    for (const [index, event] of events.entries()) {
      const hidden = this.#eventSecrets
        ? players.flatMap((id) => this.#eventSecrets?.(event, id) ?? [])
        : secrets;
      const [received] = session.getPlayerEvents([event], viewer);
      const leak = findText(received, hidden, `events[${index}]`);
      if (leak) return leak;
    }
    return null;
  }

  /** Returns everything that the player can learn from a state. */
  #getKnowledge(state: State, playerId: PlayerId, probes: readonly Command[]) {
    const view = viewOf(this.#game, state, playerId);
    const activePlayers = this.#game.getActivePlayers(state);
    const isActive = activePlayers.includes(playerId);
    return {
      view,
      actions: isActive ? (this.#game.getAvailableActions?.(view, playerId) ?? []) : [],
      activePlayers,
      timeLimit: this.#game.timer?.getTimeLimit(state) ?? null,
      errors: isActive ? probes.map((command) => this.#getError(state, playerId, command)) : [],
    };
  }

  #getError(state: State, playerId: PlayerId, command: Command) {
    const context = { playerId, random: createRandom('probe') };
    const outcome = this.#game.transition(state, command, context);
    return outcome.ok ? null : outcome.error;
  }
}

/** Finds the first text or property name that contains one of the secrets. */
export function findText(
  value: unknown,
  secrets: readonly string[],
  path = '',
): { readonly path: string; readonly secret: string } | null {
  if (typeof value === 'string') {
    const secret = secrets.find((text) => containsWord(value, text));
    return secret === undefined ? null : { path, secret };
  }
  if (typeof value !== 'object' || value === null || secrets.length === 0) return null;
  for (const [key, item] of Object.entries(value)) {
    const itemPath = Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key;
    const found =
      (Array.isArray(value) ? null : findText(key, secrets, itemPath)) ??
      findText(item, secrets, itemPath);
    if (found) return found;
  }
  return null;
}

function containsWord(text: string, word: string): boolean {
  const isLetterOrDigit = (char: string) => /[\p{L}\p{N}]/u.test(char);
  for (let at = text.indexOf(word); word !== '' && at !== -1; at = text.indexOf(word, at + 1)) {
    if (!isLetterOrDigit(text.charAt(at - 1)) && !isLetterOrDigit(text.charAt(at + word.length))) {
      return true;
    }
  }
  return false;
}
