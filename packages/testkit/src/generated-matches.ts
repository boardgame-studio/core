import {
  createRandom,
  randomAgent,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerChoice,
  type PlayerId,
  type Random,
} from '@boardgame-studio/game-sdk';
import { createSession, type GameSession } from '@boardgame-studio/state-engine';
import { MatchAssertionError } from './assertion-error.js';
import { testPlayers } from './players.js';

/** How to generate the matches for a check. */
export interface GeneratedMatches<View, Command> {
  /** The default is 20. The matches use every allowed number of players in turn. */
  readonly matches?: number;
  /** Another seed gives other matches. */
  readonly seed?: string;
  /** The options of each match, when the game has any. */
  readonly options?: unknown;
  /** A match that needs more commands fails the check. The default is 10,000. */
  readonly maxCommands?: number;
  /** Chooses the commands. By default, it picks any listed command. */
  readonly choose?: (choice: PlayerChoice<View, Command>) => Command;
}

/** One moment in a generated match. */
export interface Step<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly session: GameSession<State, Command, Event, View, Options, PlayerEvent>;
  /** What the last command caused. It is empty at the start of the match. */
  readonly events: readonly Event[];
  /**
   * Some commands that were legal for someone at some time. Most of them are illegal now, so they
   * show how the rules refuse a command.
   */
  readonly probes: readonly Command[];
  /** Random numbers for the check. They have no effect on the match. */
  readonly random: Random;
  /** Creates an error that says how to find this moment again. */
  readonly fail: (problem: string, expected?: unknown, actual?: unknown) => MatchAssertionError;
}

const PROBES = 10;

/** Plays matches and stops after every command, and at the start of each match. */
export function* generateSteps<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    matches = 20,
    seed: baseSeed = 'check',
    options,
    maxCommands = 10_000,
    choose = (choice) => randomAgent.chooseCommand(choice),
  }: GeneratedMatches<View, Command> = {},
): Generator<Step<State, Command, Event, View, Options, PlayerEvent>, void> {
  const { min, max } = game.players;
  const known = new Map<string, Command>();
  for (let match = 0; match < matches; match++) {
    const seed = `${baseSeed}-${match}`;
    const players = testPlayers(min + (match % (max - min + 1)));
    const random = createRandom(JSON.stringify(['check', seed]));
    const session = createSession(game, { players, seed, options });
    let last: { readonly playerId: PlayerId; readonly command: Command } | null = null;
    const fail = (problem: string, expected?: unknown, actual?: unknown) =>
      new MatchAssertionError(
        [
          problem,
          `Revision: ${session.revision}`,
          `Last command: ${last ? `${JSON.stringify(last.command)} from ${last.playerId}` : 'none'}`,
          `Seed: ${seed}`,
          `Players: ${players.join(', ')}`,
        ].join('\n'),
        expected,
        actual,
      );

    const createStep = (events: readonly Event[]) => {
      for (const playerId of session.players) {
        for (const command of session.getAvailableActions(playerId)) {
          known.set(JSON.stringify(command), command);
        }
      }
      const commands = [...known.values()];
      const probes =
        commands.length === 0 ? [] : Array.from({ length: PROBES }, () => random.pick(commands));
      return { session, events, probes, random, fail };
    };

    yield createStep([]);
    while (session.status === 'active') {
      if (session.revision >= maxCommands) {
        throw fail(`The match did not end within ${maxCommands} commands.`);
      }
      // Players who choose at the same time act in any order.
      const playerId = random.pick(session.activePlayers);
      const actions = session.getAvailableActions(playerId);
      const view = session.getPlayerView(playerId);
      const command = choose({ playerId, view, actions, random });
      const outcome = session.submit(playerId, command);
      if (!outcome.ok) {
        const { code, message } = outcome.error;
        throw fail(
          `The game refused the chosen command ${JSON.stringify(command)} from ${playerId}. ${code}: ${message}`,
        );
      }
      last = { playerId, command };
      yield createStep(outcome.events);
    }
  }
}
