import type {
  GameCommand,
  GameDefinition,
  GameEvent,
  GameResult,
  PlayerId,
} from '@boardgame-studio/game-sdk';
import {
  createSession,
  restoreSession,
  type GameSession,
  type MatchSetup,
} from '@boardgame-studio/state-engine';
import { MatchAssertionError } from './assertion-error.js';
import { findMismatch, type Expected } from './mismatch.js';

export interface TestMatchOptions<State> extends Partial<MatchSetup> {
  /**
   * Returns the state to start from. It receives the normal start of the match, so a test can
   * change only the parts that matter.
   *
   * Undo and replay do not work in such a match, because the rules alone do not lead to it.
   */
  readonly from?: (start: State) => State;
}

const NAMES = ['ana', 'boris', 'ceca', 'dejan', 'ema', 'filip', 'goran', 'hana'];

/**
 * Starts a match for a test.
 *
 * Without `players`, the match has the smallest number of players: `ana`, `boris`, `ceca`, and so
 * on. Without a `seed`, it uses the seed `test`.
 */
export function createTestMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { from, players, seed = 'test', ...setup }: TestMatchOptions<State> = {},
): TestMatch<State, Command, Event, View, Options, PlayerEvent> {
  const names = Array.from(
    { length: game.players.min },
    (_item, seat) => NAMES[seat] ?? `player-${seat + 1}`,
  );
  let session = createSession(game, { players: players ?? names, seed, ...setup });
  if (from) session = restoreSession(game, { ...session.save(), state: from(session.state) });
  return new TestMatch(session, seed);
}

/**
 * A match with short commands and checks.
 *
 * Each check throws an error that names the revision, the last command, and the seed. Objects that
 * a test expects can leave out properties.
 */
export class TestMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  /** The session behind this match, for everything that has no helper here. */
  readonly session: GameSession<State, Command, Event, View, Options, PlayerEvent>;
  readonly #seed: string;
  #lastCommand = 'none';
  #lastEvents: readonly Event[] = [];

  /** Use `createTestMatch`. */
  constructor(
    session: GameSession<State, Command, Event, View, Options, PlayerEvent>,
    seed: string,
  ) {
    this.session = session;
    this.#seed = seed;
  }

  get state(): State {
    return this.session.state;
  }

  /** The events of the last command, with all secrets. */
  get events(): readonly Event[] {
    return this.#lastEvents;
  }

  view(playerId: PlayerId): View {
    return this.session.getPlayerView(playerId);
  }

  /** Sends a command that the game must accept. */
  send(playerId: PlayerId, command: Command): this {
    const outcome = this.#submit(playerId, command);
    if (!outcome.ok) {
      const { code, message } = outcome.error;
      throw this.#failure(`The command was refused. ${code}: ${message}`);
    }
    this.#lastEvents = outcome.events;
    return this;
  }

  /** Sends commands one by one, each for the player whose turn it is. */
  play(...commands: readonly Command[]): this {
    for (const command of commands) {
      const [playerId, ...others] = this.session.activePlayers;
      if (playerId === undefined) {
        throw this.#failure(`The match is over, so nobody can send ${JSON.stringify(command)}.`);
      }
      if (others.length > 0) {
        throw this.#failure('Several players can act now. Use "send" to choose one of them.');
      }
      this.send(playerId, command);
    }
    return this;
  }

  /** Sends a command that must be refused with this code. It can have the wrong shape. */
  expectRefused(playerId: PlayerId, command: unknown, code: string): this {
    const outcome = this.#submit(playerId, command);
    if (outcome.ok) {
      throw this.#failure(`Expected the code ${code}, but the command was accepted.`);
    }
    if (outcome.error.code !== code) {
      throw this.#failure(
        `Expected the code ${code}, but got ${outcome.error.code}: ${outcome.error.message}`,
        code,
        outcome.error.code,
      );
    }
    return this;
  }

  expectState(expected: Expected<State>): this {
    return this.#expectMatch('state', expected, this.state);
  }

  expectView(playerId: PlayerId, expected: Expected<View>): this {
    return this.#expectMatch(`view of ${playerId}`, expected, this.view(playerId));
  }

  /** Checks all events of the last command, in order. With a player, it checks what they receive. */
  expectEvents(expected: readonly Expected<Event>[]): this;
  expectEvents(expected: readonly Expected<PlayerEvent>[], playerId: PlayerId): this;
  expectEvents(expected: readonly unknown[], playerId?: PlayerId): this {
    return playerId === undefined
      ? this.#expectMatch('events', expected, this.events)
      : this.#expectMatch(
          `events for ${playerId}`,
          expected,
          this.session.getPlayerEvents(this.events, playerId),
        );
  }

  /** Checks the complete list of commands that the player can send. The order does not matter. */
  expectActions(playerId: PlayerId, expected: readonly Command[]): this {
    const sort = (commands: readonly Command[]) =>
      commands
        .map((command) => [sortKey(command), command] as const)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([, command]) => command);
    return this.#expectMatch(
      `actions of ${playerId}`,
      sort(expected),
      sort(this.session.getAvailableActions(playerId)),
    );
  }

  /** Checks who may act now. The order does not matter. */
  expectActive(...playerIds: readonly PlayerId[]): this {
    return this.#expectMatch(
      'active players',
      [...playerIds].sort(),
      [...this.session.activePlayers].sort(),
    );
  }

  /** Checks the result. Use `null` for a match that continues. */
  expectResult(expected: Expected<GameResult> | null): this {
    return this.#expectMatch('result', expected, this.session.result);
  }

  #submit(playerId: PlayerId, command: unknown) {
    this.#lastCommand = `${JSON.stringify(command)} from ${playerId}`;
    return this.session.submit(playerId, command);
  }

  #expectMatch(name: string, expected: unknown, actual: unknown): this {
    const mismatch = findMismatch(expected, actual, name);
    if (!mismatch) return this;
    throw this.#failure(
      `Expected "${mismatch.path}" to be ${show(mismatch.expected)}, but it is ${show(mismatch.actual)}.`,
      expected,
      actual,
    );
  }

  #failure(problem: string, expected?: unknown, actual?: unknown): MatchAssertionError {
    return new MatchAssertionError(
      `${problem}\nRevision: ${this.session.revision}\nLast command: ${this.#lastCommand}\nSeed: ${this.#seed}`,
      expected,
      actual,
    );
  }
}

/** Two commands with the same content have the same key, whatever the order of their properties. */
function sortKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(sortKey).join()}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  return `{${Object.entries(value)
    .map(([key, item]) => `${JSON.stringify(key)}:${sortKey(item)}`)
    .sort()
    .join()}}`;
}

function show(value: unknown): string {
  const text = value === undefined ? 'missing' : JSON.stringify(value);
  return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}
