import {
  PlatformError,
  type AnyBot,
  type Bot,
  type GameCommand,
  type GameEvent,
  type GameResult,
} from '@boardgame-studio/sdk';
import { playMatch, type GameSession } from '@boardgame-studio/runtime-headless';
import {
  createMatchReport,
  type MatchReport,
  type SavedMatch,
} from '@boardgame-studio/core-engine';
import {
  invalid,
  planMatch,
  playersOf,
  prepare,
  type BatchGame,
  type Experiment,
  type MatchPlan,
} from './experiment.js';

export interface MatchFailure {
  /** The code of the `PlatformError`, or `BOT_FAILED` when a bot threw something else. */
  readonly code: string;
  readonly message: string;
}

/** One move of a match: the seat from 0, and its command. */
export type MatchMove = readonly [seat: number, command: unknown];

/** What happened in one match. It is plain data. */
export interface MatchRecord extends MatchPlan {
  /** How many commands the game accepted. */
  readonly commands: number;
  /** `null` when the match reached `maxCommands`, or when it failed. */
  readonly result: GameResult | null;
  /** Why the match stopped before its end: a mistake in the rules or in a bot. */
  readonly failure: MatchFailure | null;
  /** The report of the match, or `null` when it could not even start. */
  readonly report: MatchReport | null;
  /**
   * Every accepted command, when the batch keeps them (`moveBytes`). With the experiment they give the
   * whole match again, without its bots.
   */
  readonly moves?: readonly MatchMove[];
}

export interface BatchOptions {
  /** The first match. The default is 0. */
  readonly from?: number;
  /** How many matches. The default is all that are left. */
  readonly count?: number;
  /**
   * Called before each choice of a bot, with the number of the match and of its accepted commands.
   * A host that has to stop a match can then say how far it came.
   */
  readonly onTurn?: (index: number, commands: number) => void;
  /** Keeps the moves of each match that needs at most so many characters as JSON. */
  readonly moveBytes?: number;
}

/**
 * Plays the matches of an experiment one after the other, and yields each when it is over.
 *
 * A match gives the same record in every run and in every range. A match that breaks is recorded,
 * and the run goes on. Throws a `PlatformError` when the experiment does not fit the game.
 */
export async function* runBatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  batchGame: BatchGame<State, Command, Event, View, Options, PlayerEvent>,
  experiment: Experiment,
  { from = 0, count = experiment.matches - from, onTurn, moveBytes = 0 }: BatchOptions = {},
): AsyncGenerator<MatchRecord, void, void> {
  const bots = prepare(batchGame, experiment);
  if (![from, count].every((value) => Number.isSafeInteger(value) && value >= 0)) {
    throw invalid(`Expected a range from 0, but got ${count} matches from ${from}.`);
  }
  if (from + count > experiment.matches) {
    throw invalid(
      `The experiment has ${experiment.matches} matches, so it has no ${count} from ${from}.`,
    );
  }
  for (let index = from; index < from + count; index += 1) {
    const plan = planMatch(experiment, index);
    const { session, failure: broken } = await play(
      batchGame,
      bots,
      experiment,
      plan,
      (running) => {
        onTurn?.(index, running.revision);
      },
    );
    let report: MatchReport | null = null;
    let failure = broken;
    let moves: MatchMove[] | null = null;
    try {
      const saved = session?.save() ?? null;
      moves = saved && moveBytes > 0 ? movesOf(saved, moveBytes) : null;
      report =
        saved &&
        createMatchReport(batchGame.game, saved, {
          failure: broken,
          metrics: batchGame.metrics ?? [],
          bots: Object.fromEntries(plan.seats.map(({ playerId, bot }) => [playerId, bot])),
        });
      // Playing it again can show that the rules are not deterministic.
      failure ??= report?.failure ?? null;
    } catch (error) {
      failure ??= describe(error);
    }
    yield {
      ...plan,
      commands: session?.revision ?? 0,
      result: failure ? null : (session?.result ?? null),
      failure,
      report,
      ...(moves === null ? {} : { moves }),
    };
  }
}

/** The moves of a match of bots, or `null` when they are too large to keep. */
function movesOf(
  { players, history }: Pick<SavedMatch, 'players' | 'history'>,
  moveBytes: number,
): MatchMove[] | null {
  const moves: MatchMove[] = [];
  for (const entry of history) {
    if (entry.kind !== 'command') return null;
    moves.push([players.indexOf(entry.playerId), entry.command]);
  }
  return JSON.stringify(moves).length <= moveBytes ? moves : null;
}

/**
 * Plays one match of an experiment again, and returns its session. `save()` gives the replay.
 *
 * A match that failed ends at the last command that the game accepted. For a match that a host had
 * to stop, set `maxCommands` to the commands of its record, or it runs into the same problem.
 * Throws a `PlatformError` when the experiment does not fit the game, or when the match cannot
 * start.
 */
export async function replayBatchMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  batchGame: BatchGame<State, Command, Event, View, Options, PlayerEvent>,
  experiment: Experiment,
  index: number,
): Promise<GameSession<State, Command, Event, View, Options, PlayerEvent>> {
  const bots = prepare(batchGame, experiment);
  const { session, failure } = await play(
    batchGame,
    bots,
    experiment,
    planMatch(experiment, index),
  );
  if (session) return session;
  throw new PlatformError(failure.code, failure.message);
}

/** A match that broke has a session too, unless it could not even start. */
type Played<Session> =
  | { readonly session: Session; readonly failure: MatchFailure | null }
  | { readonly session: null; readonly failure: MatchFailure };

async function play<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  { game }: BatchGame<State, Command, Event, View, Options, PlayerEvent>,
  bots: ReadonlyMap<string, AnyBot>,
  { options, maxCommands }: Experiment,
  { seed, seats }: MatchPlan,
  onChoice?: (session: GameSession<State, Command, Event, View, Options, PlayerEvent>) => void,
): Promise<Played<GameSession<State, Command, Event, View, Options, PlayerEvent>>> {
  const botOf = new Map(seats.map(({ playerId, bot }) => [playerId, bots.get(bot)]));
  let session: GameSession<State, Command, Event, View, Options, PlayerEvent> | null = null;
  try {
    const finished = await playMatch(game, {
      players: playersOf(seats),
      seed,
      options,
      ...(maxCommands === undefined ? {} : { maxCommands }),
      bots: (playerId) => {
        const bot = botOf.get(playerId) as Bot<View, Command>;
        if (!onChoice) return bot;
        return {
          chooseCommand(choice) {
            if (session) onChoice(session);
            return bot.chooseCommand(choice);
          },
        };
      },
      onStart: (started) => {
        session = started;
      },
    });
    return { session: finished, failure: null };
  } catch (error) {
    return { session, failure: describe(error) };
  }
}

function describe(error: unknown): MatchFailure {
  return {
    code: error instanceof PlatformError ? error.code : 'BOT_FAILED',
    message: error instanceof Error ? error.message : String(error),
  };
}
