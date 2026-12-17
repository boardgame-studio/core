import {
  createRandom,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
  type Random,
} from '@boardgame-studio/game-sdk';
import { findDifference } from '@boardgame-studio/state-engine';
import { generateSteps, type GeneratedMatches, type Step } from './generated-matches.js';

/** Describes what a player must not learn. Give at least one of the two functions. */
export interface PrivacyRules<State> {
  /**
   * Lists texts that the player must not find anywhere in their data, such as the cards in the
   * hands of the others. Leave out what the player already knows.
   */
  readonly secrets?: (state: State, playerId: PlayerId) => readonly string[];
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
  { secrets, changeSecrets, ...generated }: PrivacyRules<State> & GeneratedMatches<View, Command>,
): void {
  const checker = new PrivacyChecker(game, { secrets, changeSecrets });
  for (const step of generateSteps(game, generated)) checker.check(step);
  checker.finish();
}

/** Illegal commands to try at each step. */
const PROBES = 10;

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
  readonly #changeSecrets: PrivacyRules<State>['changeSecrets'];
  /** Commands that were legal for someone at some time. Most of them are illegal now. */
  readonly #commands = new Map<string, Command>();
  #foundSecrets = false;

  constructor(
    game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
    {
      secrets = () => [],
      changeSecrets,
    }: { [Key in keyof PrivacyRules<State>]: PrivacyRules<State>[Key] | undefined },
  ) {
    this.#game = game;
    this.#secrets = secrets;
    this.#changeSecrets = changeSecrets;
  }

  check(step: Step<State, Command, Event, View, Options, PlayerEvent>): void {
    const { session, random } = step;
    for (const playerId of session.players) {
      for (const command of session.getAvailableActions(playerId)) {
        this.#commands.set(JSON.stringify(command), command);
      }
    }
    const known = [...this.#commands.values()];
    const probes =
      known.length === 0 ? [] : Array.from({ length: PROBES }, () => random.pick(known));
    for (const playerId of session.players) this.#checkPlayer(step, playerId, probes);
  }

  /** Fails when no check could have found anything. */
  finish(): void {
    if (!this.#foundSecrets) {
      throw new Error(
        'The privacy rules never described a secret, so this check could not find a leak.',
      );
    }
  }

  #checkPlayer(
    { session, events, random, fail }: Step<State, Command, Event, View, Options, PlayerEvent>,
    playerId: PlayerId,
    probes: readonly Command[],
  ): void {
    const { state } = session;
    const knowledge = this.#getKnowledge(state, playerId, probes);

    const secrets = this.#secrets(state, playerId);
    this.#foundSecrets ||= secrets.length > 0;
    const leak = findText(
      { ...knowledge, events: session.getPlayerEvents(events, playerId) },
      secrets,
    );
    if (leak) throw fail(`${playerId} can see the secret "${leak.secret}" in "${leak.path}".`);

    if (!this.#changeSecrets) return;
    const changed = this.#changeSecrets(state, playerId, random);
    if (!findDifference(state, changed, '')) return;
    this.#foundSecrets = true;
    const after = this.#getKnowledge(changed, playerId, probes);
    const difference = findDifference(knowledge, after, '');
    if (difference) {
      throw fail(
        `${playerId} can see a secret in "${difference.path.slice(1)}". It changes from ${JSON.stringify(difference.expected)} to ${JSON.stringify(difference.actual)} when only secrets change.`,
      );
    }
  }

  /** Returns everything that the player can learn from a state. */
  #getKnowledge(state: State, playerId: PlayerId, probes: readonly Command[]) {
    const view = this.#game.getPlayerView(state, playerId);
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
    const secret = secrets.find((text) => text !== '' && value.includes(text));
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
