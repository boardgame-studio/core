import {
  createRandom,
  findNonJson,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
} from '@boardgame-studio/sdk';
import {
  createSession,
  findDifference,
  getViewers,
  replayMatch,
  restoreSession,
} from '@boardgame-studio/core-engine';
import { findBrokenInvariant, type Invariants } from './check-invariants.js';
import { PrivacyChecker, type PrivacyRules } from './check-privacy.js';
import { generateSteps, type GeneratedMatches, type Step } from './generated-matches.js';

export interface GameChecks<State, Event, View, Command>
  extends PrivacyRules<State, Event>, GeneratedMatches<View, Command> {
  readonly invariants?: Invariants<State>;
}

/**
 * Checks that a game keeps the rules of the platform. Every game should have a test that calls it.
 *
 * It plays generated matches and checks that:
 *
 * - each match ends
 * - the rules accept every listed command, and refuse other commands without an error in the code
 * - the same seed and commands give the same match, also after saving and in a replay
 * - the given invariants hold, and no player can see the given secrets
 * - a spectator sees no secret of any player, when the game can have spectators
 */
export function checkGame<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    invariants = {},
    secrets,
    eventSecrets,
    changeSecrets,
    ...generated
  }: GameChecks<State, Event, View, Command> = {},
): void {
  checkSchema(game);
  const privacy =
    secrets || changeSecrets
      ? new PrivacyChecker(game, { secrets, eventSecrets, changeSecrets })
      : null;
  for (const step of generateSteps(game, generated)) {
    findBrokenInvariant(step, invariants);
    checkPlayerData(game, step);
    checkCommands(game, step);
    privacy?.check(step);
    if (step.session.status === 'finished') checkSecondRun(game, step);
  }
  privacy?.finish();
}

function checkSchema({
  id,
  commandSchema,
}: {
  readonly id: string;
  readonly commandSchema: { safeParse(value: unknown): { readonly success: boolean } };
}): void {
  for (const command of [null, 'text', [], {}, { type: 'NOT_A_COMMAND' }]) {
    if (commandSchema.safeParse(command).success) {
      throw new Error(`The command schema of "${id}" accepts ${JSON.stringify(command)}.`);
    }
  }
}

/** The engine checks state, events, and commands itself, but it passes views on unchecked. */
function checkPlayerData<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { session, events, fail }: Step<State, Command, Event, View, Options, PlayerEvent>,
): void {
  for (const playerId of getViewers(game, session.players)) {
    const data = {
      view: session.getPlayerView(playerId),
      events: session.getPlayerEvents(events, playerId),
      actions: session.getAvailableActions(playerId),
    };
    const problem = findNonJson(data);
    if (problem !== null) {
      throw fail(`${playerId} receives a value that is not plain JSON data at "${problem}".`);
    }
  }
}

function checkCommands<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { session, probes, fail }: Step<State, Command, Event, View, Options, PlayerEvent>,
): void {
  for (const playerId of session.activePlayers) {
    const listed = session.getAvailableActions(playerId);
    const keys = new Set(listed.map((command) => JSON.stringify(command)));
    const send = (command: Command) => {
      try {
        const context = { playerId, random: createRandom('command') };
        return game.transition(session.state, command, context);
      } catch (error) {
        throw fail(
          `The rules threw an error for ${JSON.stringify(command)} from ${playerId}. They must use "reject" for an illegal move, and must not change the state that they receive. ${String(error)}`,
        );
      }
    };

    for (const command of listed) {
      const result = game.commandSchema.safeParse(command).success
        ? send(command)
        : { ok: false as const, error: { code: 'INVALID_COMMAND' } };
      if (!result.ok) {
        throw fail(
          `"getAvailableActions" lists ${JSON.stringify(command)} for ${playerId}, but the game refuses it with ${result.error.code}.`,
        );
      }
    }
    for (const command of probes) {
      if (send(command).ok && !keys.has(JSON.stringify(command))) {
        throw fail(
          `The rules accept ${JSON.stringify(command)} from ${playerId}, but "getAvailableActions" does not list it.`,
        );
      }
    }
  }
}

/** Plays the finished match again, and saves and restores it halfway. */
function checkSecondRun<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { session, fail }: Step<State, Command, Event, View, Options, PlayerEvent>,
): void {
  const original = session.save();
  const { players, seed, options } = original;
  let second = createSession(game, { players, seed, options });
  const half = Math.floor(session.revision / 2);
  for (const entry of session.history) {
    if (second.revision === half) {
      second = restoreSession(game, JSON.parse(JSON.stringify(second.save())));
    }
    if (entry.kind === 'command') second.submit(entry.playerId, entry.command);
  }
  const difference =
    findDifference(original, second.save(), 'match') ?? replayMatch(game, original).difference;
  if (difference) {
    throw fail(
      `The same seed and commands gave another match. The first difference is in "${difference.path}". The rules must be deterministic, and everything that they need must be in the state.`,
      difference.expected,
      difference.actual,
    );
  }
}
