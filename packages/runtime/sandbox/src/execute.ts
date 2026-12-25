import {
  createRandom,
  findBots,
  findTutorial,
  guideBot,
  PlatformError,
  RANDOM_BOT,
  randomBot,
  SPECTATOR_ID,
  teachGame,
  type AnyBot,
  type AnyTutorial,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
} from '@boardgame-studio/sdk';
import {
  createSession,
  restoreSession,
  type CommandError,
  type GameSession,
} from '@boardgame-studio/core-engine';
import { DEFAULT_LIMITS, type ExecutionLimits } from './limits.js';
import {
  botSeatsOf,
  SANDBOX_CONTRACT_VERSION,
  stepRequestSchema,
  type StepFailure,
  type StepOutcome,
  type StepRequest,
  type StepResult,
  type StepRevision,
} from './messages.js';

/** The modules of a bundle in the sandbox: `rules.js` and, if any, the others. */
export interface BundleModules {
  readonly rules: Readonly<Record<string, unknown>>;
  readonly bots?: Readonly<Record<string, unknown>> | undefined;
  /** Imports `metrics.js`. Only a report and a description do, so it cannot break a step. */
  readonly metrics?: (() => Promise<Readonly<Record<string, unknown>>>) | undefined;
  /** Imports `tutorial.js`. Only the steps of a tutorial and a description do. */
  readonly tutorial?: (() => Promise<Readonly<Record<string, unknown>>>) | undefined;
}

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
type AnySession = GameSession<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

/**
 * Runs one step inside the sandbox: restores or starts the match, applies the request, lets server
 * bots move, and returns the new saved match with one update per player for each revision.
 *
 * It runs game code, so it belongs inside the sandbox only. It keeps nothing between calls. Throws
 * when the game's code throws; `executeStepSafely` turns that into a failure.
 */
export async function executeStep(
  modules: BundleModules,
  input: unknown,
  limits: ExecutionLimits = DEFAULT_LIMITS,
): Promise<StepResult> {
  const parsed = stepRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new PlatformError('INVALID_ARGUMENT', 'The step request does not fit the contract.');
  }
  const request = parsed.data;
  const game = await playedGame(modules, request);
  const watched = game.spectators !== undefined;
  const fallback = request.kind === 'continue' && request.fallback === true;
  const bots = fallback ? fallbackBotsOf(request) : botsOf(modules, request);
  // A fallback replaces one move; the bots themselves go on in the next step.
  const maxBotMoves = fallback ? Math.min(1, limits.maxBotMoves) : limits.maxBotMoves;

  let session: AnySession;
  if (request.kind === 'start') {
    const { players, seed, options, allowUndo } = request.setup;
    session = createSession(game, {
      players,
      seed,
      ...(options === undefined ? {} : { options }),
      ...(allowUndo === undefined ? {} : { allowUndo }),
    });
  } else {
    session = restoreSession(game, request.savedMatch);
  }

  const revisions: StepRevision[] = [];
  const record = (events: readonly GameEvent[]) =>
    revisions.push(snapshot(session, events, request, watched));

  if (request.kind === 'start') {
    record([]);
  } else if (request.kind === 'command') {
    const repeated = findCommand(session, request.playerId, request.commandId);
    if (repeated !== null) {
      return refused(engine('DUPLICATE_COMMAND', 'This command was already applied.'), repeated);
    }
    const outcome = session.submit(request.playerId, request.command, {
      commandId: request.commandId,
      expectedRevision: request.expectedRevision,
    });
    if (!outcome.ok) return refused(outcome.error, session.revision);
    record(outcome.events);
  } else if (request.kind === 'timeout') {
    const outcome = session.submitTimeout(request.limitId);
    if (!outcome.ok) return refused(outcome.error, session.revision);
    record(outcome.events);
  } else if (request.kind === 'undo') {
    try {
      session.undo(request.steps ?? 1);
    } catch (error) {
      // Not allowed, too many steps, or a game that is not deterministic: the match stays.
      if (error instanceof PlatformError) {
        return refused(engine(error.code, error.message), session.revision);
      }
      throw error;
    }
    record([]);
  }

  let botMoves = 0;
  // After an undo the bots wait, as in the Studio: they would play the same move again.
  while (request.kind !== 'undo' && session.status === 'active' && botMoves < maxBotMoves) {
    const playerId = session.activePlayers.find((active) => bots.has(active));
    const bot = playerId === undefined ? undefined : bots.get(playerId);
    if (playerId === undefined || bot === undefined) break;
    const command = await bot.chooseCommand({
      playerId,
      view: session.getPlayerView(playerId),
      actions: session.getAvailableActions(playerId),
      // Seeded by the revision, so the same match always gives the bot the same numbers.
      random: createRandom(
        JSON.stringify([
          fallback ? 'fallback' : 'player',
          session.seed,
          playerId,
          session.revision,
        ]),
      ),
    });
    const outcome = session.submit(playerId, command);
    if (!outcome.ok) {
      throw new PlatformError(
        'BOT_ERROR',
        `The bot of "${playerId}" chose a command that the game refused: ${outcome.error.code}.`,
      );
    }
    botMoves += 1;
    record(outcome.events);
  }

  if (revisions.length === 0) {
    // A `continue` step with no bot to move: the match stays as it is.
    return refused(engine('NOTHING_TO_DO', 'No server bot has to move.'), session.revision);
  }
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    outcome: 'committed',
    savedMatch: session.save(),
    revisions,
    botMoves,
  };
}

/**
 * `executeStep`, with every error of the game's code turned into an `EXECUTION_ERROR` failure. The
 * message names the code of the error, so a designer can find it, but carries no state of the match.
 */
export async function executeStepSafely(
  modules: BundleModules,
  input: unknown,
  limits: ExecutionLimits = DEFAULT_LIMITS,
): Promise<StepOutcome> {
  try {
    return { ok: true, result: await executeStep(modules, input, limits) };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/** The failure that stands for an error of the game's code. */
export function failureOf(error: unknown): StepFailure {
  const code = error instanceof PlatformError ? error.code : 'ERROR';
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'EXECUTION_ERROR', message: `${code}: ${message}`.slice(0, 2_000) };
}

export function gameOf({ rules }: BundleModules): AnyGame {
  const game = rules.default;
  if (typeof game !== 'object' || game === null || !('id' in game) || !('transition' in game)) {
    throw new PlatformError(
      'INVALID_BUNDLE',
      'rules.js has no game definition as its default export.',
    );
  }
  return game as AnyGame;
}

/** The tutorial of a bundle, or `null` when it has none. */
export async function tutorialOf({ tutorial }: BundleModules): Promise<AnyTutorial | null> {
  return tutorial === undefined ? null : findTutorial(await tutorial());
}

/** The game that a request plays: the game itself, or the one that teaches it. */
async function playedGame(modules: BundleModules, request: StepRequest): Promise<AnyGame> {
  const game = gameOf(modules);
  if (request.tutorial !== true) return game;
  const tutorial = await tutorialOf(modules);
  if (tutorial === null) throw new PlatformError('NO_TUTORIAL', 'The game has no tutorial.');
  return teachGame(game, tutorial);
}

function botsOf(modules: BundleModules, request: StepRequest): Map<PlayerId, AnyBot> {
  const bots = new Map<PlayerId, AnyBot>();
  const seats = botSeatsOf(request);
  if (seats.size === 0) return bots;
  const offered = findBots(modules.bots ?? {});
  const listsActions = gameOf(modules).getAvailableActions !== undefined;
  for (const [playerId, id] of seats) {
    const entry =
      offered.get(id) ?? (id === RANDOM_BOT.id && listsActions ? RANDOM_BOT : undefined);
    if (entry === undefined) {
      throw new PlatformError('UNKNOWN_BOT', `The game has no bot with the ID "${id}".`);
    }
    bots.set(playerId, request.tutorial === true ? guideBot(entry.bot) : entry.bot);
  }
  return bots;
}

/** A random player in each bot's seat, so that the bundle's bots do not run. */
function fallbackBotsOf(request: StepRequest): Map<PlayerId, AnyBot> {
  return new Map([...botSeatsOf(request).keys()].map((playerId) => [playerId, randomBot]));
}

/** The updates of every player, and of spectators, at the session's revision now. */
function snapshot(
  session: AnySession,
  events: readonly GameEvent[],
  request: StepRequest,
  watched: boolean,
): StepRevision {
  const bots = botSeatsOf(request);
  const names = request.names ?? {};
  return {
    revision: session.revision,
    timeLimit: session.timeLimit,
    updates: session.players.map((playerId) =>
      session.getPlayerUpdate(playerId, events, {
        names,
        // A seat that a server bot plays chooses no commands on a screen.
        canAct: !bots.has(playerId),
      }),
    ),
    ...(watched ? { spectator: session.getPlayerUpdate(SPECTATOR_ID, events, { names }) } : {}),
  };
}

/** The revision that a player's command with this ID made, or `null` when there is none. */
function findCommand(session: AnySession, playerId: PlayerId, commandId: string): number | null {
  const entry = session.history.find(
    (item) => item.kind === 'command' && item.playerId === playerId && item.commandId === commandId,
  );
  return entry?.revision ?? null;
}

function engine(code: string, message: string): CommandError {
  return { source: 'engine', code, message };
}

/** A refusal with everything that the engine said, so a host can pass it on to the player. */
function refused(error: CommandError, revision: number): StepResult {
  const { source, code, message, details } = error;
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    outcome: 'refused',
    source,
    code,
    message,
    ...(details === undefined ? {} : { details }),
    revision,
  };
}
