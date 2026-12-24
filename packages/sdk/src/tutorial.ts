import type { AnyBot } from './bot.js';
import { PlatformError } from './errors.js';
import type { GameCommand, GameDefinition, GameEvent, SetupContext } from './game-definition.js';
import { noOptions, type NoOptions } from './options.js';
import type { PlayerId } from './player.js';
import { accept, reject } from './transition.js';

/** What a step can look at: what the player who moves may know. */
export interface TutorialMoment<View> {
  readonly playerId: PlayerId;
  readonly view: View;
  /** The step that the learner is at. The first one is 1. */
  readonly step: number;
}

/** One thing that the learner reads, and the moves that go with it. */
export interface TutorialStep<View = unknown, Command = GameCommand> {
  /** A few words, such as `Rivers`. Steps in a row can have the same title. */
  readonly title: string;
  /** What the learner reads before the move, in a few short sentences. */
  readonly text: string;
  /**
   * More precise texts for the moments inside a move that only a client knows, such as a card that
   * is chosen but not played. The client decides which names it uses, and shows them itself.
   */
  readonly hints?: Readonly<Record<string, string>>;
  /** Says whether the learner may make a move now. Without it, every legal move is fine. */
  readonly allow?: (command: Command, moment: TutorialMoment<View>) => boolean;
  /** How many moves of the learner the step lasts. The default is 1. The last step never ends. */
  readonly moves?: number;
}

/**
 * A match that teaches the game. The learner has the first seat. It is a normal match of the game,
 * so the texts can only promise what the rules really do.
 */
export interface Tutorial<
  State = unknown,
  Command extends GameCommand = GameCommand,
  View = unknown,
  Options = unknown,
> {
  /** How many players sit at the table. The default is the smallest number that the game allows. */
  readonly players?: number;
  /** The options of the game for this match. The default is the default of each option. */
  readonly options?: unknown;
  /** Prepares the start, such as the cards of a hand. Without it, the game starts as always. */
  readonly setup?: (context: SetupContext<Options>) => State;
  readonly steps: readonly TutorialStep<View, Command>[];
  /**
   * The move that another player must make now, or `null` when they choose. A move that the rules
   * do not allow has no effect. The test kit finds it.
   */
  readonly others?: (moment: TutorialMoment<View>) => Command | null;
  /** What the learner reads at the end of the match. */
  readonly end?: { readonly title: string; readonly text: string };
  /** The ID of the bot in the other seats. The default is the first bot that the game offers. */
  readonly bot?: string;
}

/** A tutorial of any game. */
export type AnyTutorial = Tutorial;

/** The state of a match that teaches: the state of the game, and how far the learner is. */
export interface TaughtState<State> {
  readonly learner: PlayerId;
  /** How many moves the learner has made. */
  readonly moves: number;
  readonly game: State;
}

/** The limits of a tutorial, for every host that shows it. */
export const TUTORIAL_LIMITS = { steps: 100, title: 60, text: 600, hints: 20 } as const;

/**
 * Defines the tutorial of a game. The module `core/src/tutorial/index.ts` has it as its default
 * export. The game is there for the types, and to check that the tutorial fits it.
 *
 * Throws a `PlatformError` with the code `INVALID_TUTORIAL` when the tutorial has a mistake.
 */
export function defineTutorial<Game extends SomeGame>(
  game: Game,
  tutorial: TutorialOf<Game>,
): TutorialOf<Game> {
  checkTutorial(tutorial);
  checkFit(game, tutorial);
  return tutorial;
}

// The types of a definition have no common one: some are what its functions receive, and others what
// they return.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Whatever = any;
type SomeGame = GameDefinition<Whatever, Whatever, Whatever, Whatever, Whatever, Whatever>;

/** The tutorial that fits a game. */
export type TutorialOf<Game extends SomeGame> =
  Game extends GameDefinition<
    infer State,
    infer Command,
    Whatever,
    infer View,
    infer Options,
    Whatever
  >
    ? Tutorial<State, Command, View, Options>
    : never;

/** The tutorial of a game from its module, or `null` for a game without one. */
export function findTutorial(module: Readonly<Record<string, unknown>> | null): AnyTutorial | null {
  if (module === null) return null;
  const tutorial = module.default;
  checkTutorial(tutorial);
  return tutorial;
}

/** The ID of a game while it teaches. A saved match with it opens only as a tutorial. */
export function getTutorialId(gameId: string): string {
  return `${gameId}-tutorial`;
}

/**
 * Turns a game and its tutorial into a game that teaches. The result is a game like any other, so
 * every host can play it, take moves back, save it and show it again.
 *
 * It has no options and no time limits.
 */
export function teachGame<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  tutorial: Tutorial<NoInfer<State>, NoInfer<Command>, NoInfer<View>, NoInfer<Options>>,
): GameDefinition<TaughtState<State>, Command, Event, View, NoOptions, PlayerEvent> {
  checkFit(game, tutorial);
  const { steps, end, others } = tutorial;
  const count = tutorial.players ?? game.players.min;
  const { spectators } = game;

  /** The place of the current step in the list. The last step stays. */
  const findStep = (moves: number): number => {
    let left = moves;
    const index = steps.findIndex(({ moves: length = 1 }) => {
      left -= length;
      return left < 0;
    });
    return index === -1 ? steps.length - 1 : index;
  };

  /** The commands that fit the step. When none does, the player is free, so a match never stops. */
  const chooseActions = (
    { learner, moves, game: state }: TaughtState<State>,
    actions: readonly Command[],
    playerId: PlayerId,
  ): readonly Command[] => {
    const index = findStep(moves);
    const moment = (): TutorialMoment<View> => ({
      playerId,
      view: game.getPlayerView(state, playerId),
      step: index + 1,
    });
    let fitting = actions;
    if (playerId === learner) {
      const allow = steps[index]?.allow;
      if (allow) {
        const now = moment();
        fitting = actions.filter((command) => allow(command, now));
      }
    } else if (others) {
      const wish = others(moment());
      if (wish !== null) fitting = actions.filter((command) => isSame(command, wish));
    }
    return fitting.length === 0 ? actions : fitting;
  };

  const listActions = (state: State, playerId: PlayerId): readonly Command[] =>
    game.getAvailableActions?.(game.getPlayerView(state, playerId), playerId) ?? [];

  /** A command that the game does not list, such as cards in another order, can fit too. */
  const fits = (state: TaughtState<State>, command: Command, playerId: PlayerId): boolean => {
    const actions = listActions(state.game, playerId);
    const chosen = chooseActions(state, actions, playerId);
    if (chosen === actions || chosen.some((own) => isSame(own, command))) return true;
    const index = findStep(state.moves);
    return (
      playerId === state.learner &&
      steps[index]?.allow?.(command, {
        playerId,
        view: game.getPlayerView(state.game, playerId),
        step: index + 1,
      }) === true
    );
  };

  return {
    id: getTutorialId(game.id),
    version: game.version,
    players: { min: count, max: count },
    optionsSchema: noOptions,
    commandSchema: game.commandSchema,
    setup({ players, random }) {
      const options = game.optionsSchema.parse(tutorial.options ?? {});
      const context = { players, options, random };
      return {
        learner: players[0] ?? '',
        moves: 0,
        game: tutorial.setup?.(context) ?? game.setup(context),
      };
    },
    getActivePlayers: (state) => game.getActivePlayers(state.game),
    transition(state, command, context) {
      const { playerId } = context;
      if (!fits(state, command, playerId)) {
        return reject('LESSON', 'The tutorial shows another move now.');
      }
      const result = game.transition(state.game, command, context);
      if (!result.ok) return result;
      const moves = state.moves + (playerId === state.learner ? 1 : 0);
      return accept({ ...state, moves, game: result.state }, result.events);
    },
    getPlayerView: (state, playerId) => game.getPlayerView(state.game, playerId),
    getPlayerEvent: (event, playerId) => game.getPlayerEvent(event, playerId),
    ...(spectators && {
      spectators: {
        getView: (state: TaughtState<State>) => spectators.getView(state.game),
        getEvent: (event: Event) => spectators.getEvent(event),
      },
    }),
    getAvailableActions: (view, playerId) => game.getAvailableActions?.(view, playerId) ?? [],
    getGameResult: (state) => game.getGameResult(state.game),
    guide: {
      chooseActions,
      getStep: ({ moves }) => findStep(moves) + 1,
      getLesson({ learner, moves, game: state }, playerId) {
        if (playerId !== learner) return null;
        const isOver = game.getGameResult(state) !== null;
        const isWaiting = !isOver && !game.getActivePlayers(state).includes(learner);
        const index = isOver
          ? steps.length - 1
          : findStep(isWaiting ? Math.max(moves - 1, 0) : moves);
        const step = steps[index];
        if (!step) return null;
        const { title, text } = isOver
          ? (end ?? { title: 'The end', text: 'You know how to play now.' })
          : step;
        return {
          step: index + 1,
          steps: steps.length,
          title,
          text,
          ...(step.hints && !isOver ? { hints: step.hints } : {}),
          isOver,
        };
      },
    },
  };
}

/**
 * Lets a bot play in a tutorial: it makes the move that the tutorial asks for, and chooses itself
 * when there is a choice. Other bots may plan their moves without a look at the list.
 */
export function guideBot(bot: AnyBot): AnyBot {
  return {
    ...bot,
    chooseCommand: (choice) => {
      const [only, ...others] = choice.actions;
      return only !== undefined && others.length === 0 ? only : bot.chooseCommand(choice);
    },
  };
}

/** Compares two values of JSON. The order of the properties does not matter. */
function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        isSame((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

function checkFit(
  game: {
    readonly id: string;
    readonly players: { readonly min: number; readonly max: number };
    readonly getAvailableActions?: unknown;
  },
  { players }: { readonly players?: number },
): void {
  if (game.getAvailableActions === undefined) {
    throw invalid(`The game "${game.id}" needs "getAvailableActions" for a tutorial.`);
  }
  const { min, max } = game.players;
  if (players !== undefined && !(Number.isInteger(players) && players >= min && players <= max)) {
    throw invalid(
      `The tutorial has ${String(players)} players, but the game needs ${String(min)} to ${String(max)}.`,
    );
  }
}

function checkTutorial(value: unknown): asserts value is AnyTutorial {
  if (!isObject(value) || !Array.isArray(value.steps)) {
    throw invalid('The tutorial of a game must come from "defineTutorial".');
  }
  const steps = value.steps as readonly unknown[];
  if (steps.length === 0 || steps.length > TUTORIAL_LIMITS.steps) {
    throw invalid(`A tutorial needs 1 to ${String(TUTORIAL_LIMITS.steps)} steps.`);
  }
  for (const [index, step] of steps.entries()) {
    const place = `Step ${String(index + 1)}`;
    if (!isObject(step)) throw invalid(`${place} must be an object with "title" and "text".`);
    checkTexts(place, step);
    const { hints, moves, allow } = step;
    if (hints !== undefined) {
      if (!isObject(hints) || Object.keys(hints).length > TUTORIAL_LIMITS.hints) {
        throw invalid(
          `${place} needs "hints" with at most ${String(TUTORIAL_LIMITS.hints)} texts.`,
        );
      }
      for (const [name, hint] of Object.entries(hints)) {
        checkText(place, `hints.${name}`, hint, TUTORIAL_LIMITS.text);
      }
    }
    if (moves !== undefined && !(Number.isInteger(moves) && (moves as number) > 0)) {
      throw invalid(`${place} needs "moves" as a whole number above 0.`);
    }
    if (allow !== undefined && typeof allow !== 'function') {
      throw invalid(`${place} needs "allow" as a function.`);
    }
  }
  if (value.end !== undefined) {
    if (!isObject(value.end)) throw invalid('"end" must have a "title" and a "text".');
    checkTexts('"end"', value.end);
  }
}

function checkTexts(place: string, { title, text }: Record<string, unknown>): void {
  checkText(place, 'title', title, TUTORIAL_LIMITS.title);
  checkText(place, 'text', text, TUTORIAL_LIMITS.text);
}

function checkText(place: string, field: string, value: unknown, max: number): void {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw invalid(`${place} needs "${field}" with 1 to ${String(max)} characters.`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function invalid(message: string): PlatformError {
  return new PlatformError('INVALID_TUTORIAL', message);
}
