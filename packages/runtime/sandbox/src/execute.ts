import {
  createRandom,
  isAgent,
  PlatformError,
  randomAgent,
  type AnyAgent,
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
  agentSeatsOf,
  SANDBOX_CONTRACT_VERSION,
  stepRequestSchema,
  type StepOutcome,
  type StepRequest,
  type StepResult,
  type StepRevision,
} from './messages.js';

/** The modules of a bundle, as the sandbox imported them: `rules.js` and, if any, `agents.js`. */
export interface BundleModules {
  readonly rules: Readonly<Record<string, unknown>>;
  readonly agents?: Readonly<Record<string, unknown>> | undefined;
}

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
type AnySession = GameSession<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

/**
 * Runs one step inside the sandbox: restores or starts the match, applies the request, lets server
 * agents move, and returns the new saved match with one update per player for each revision.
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
  const game = gameOf(modules);
  const fallback = request.kind === 'continue' && request.fallback === true;
  const agents = fallback ? fallbackAgentsOf(request) : agentsOf(modules, request);
  // A fallback replaces one move; the agents themselves go on in the next step.
  const maxAgentMoves = fallback ? Math.min(1, limits.maxAgentMoves) : limits.maxAgentMoves;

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
    revisions.push(snapshot(session, events, request));

  if (request.kind === 'start') {
    revisions.push(snapshot(session, [], request));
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

  let agentMoves = 0;
  // After an undo the agents wait, as in the Studio: they would play the same move again.
  while (request.kind !== 'undo' && session.status === 'active' && agentMoves < maxAgentMoves) {
    const playerId = session.activePlayers.find((active) => agents.has(active));
    const agent = playerId === undefined ? undefined : agents.get(playerId);
    if (playerId === undefined || agent === undefined) break;
    const command = await agent.chooseCommand({
      playerId,
      view: session.getPlayerView(playerId),
      actions: session.getAvailableActions(playerId),
      // Seeded by the revision, so the same match always gives the agent the same numbers.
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
        'AGENT_ERROR',
        `The agent of "${playerId}" chose a command that the game refused: ${outcome.error.code}.`,
      );
    }
    agentMoves += 1;
    record(outcome.events);
  }

  if (revisions.length === 0) {
    // A `continue` step with no agent to move: the match stays as it is.
    return refused(engine('NOTHING_TO_DO', 'No server agent has to move.'), session.revision);
  }
  return {
    contractVersion: SANDBOX_CONTRACT_VERSION,
    outcome: 'committed',
    savedMatch: session.save(),
    revisions,
    agentMoves,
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
    const code = error instanceof PlatformError ? error.code : 'ERROR';
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      failure: { code: 'EXECUTION_ERROR', message: `${code}: ${message}`.slice(0, 2_000) },
    };
  }
}

function gameOf({ rules }: BundleModules): AnyGame {
  const game = rules.default;
  if (typeof game !== 'object' || game === null || !('id' in game) || !('transition' in game)) {
    throw new PlatformError(
      'INVALID_BUNDLE',
      'rules.js has no game definition as its default export.',
    );
  }
  return game as AnyGame;
}

function agentsOf(modules: BundleModules, request: StepRequest): Map<PlayerId, AnyAgent> {
  const agents = new Map<PlayerId, AnyAgent>();
  for (const [playerId, name] of agentSeatsOf(request)) {
    const agent = modules.agents?.[name];
    if (!isAgent(agent)) {
      throw new PlatformError('UNKNOWN_AGENT', `agents.js has no agent named "${name}".`);
    }
    agents.set(playerId, agent);
  }
  return agents;
}

/** A random player in each agent's seat, so that the bundle's agents do not run. */
function fallbackAgentsOf(request: StepRequest): Map<PlayerId, AnyAgent> {
  return new Map([...agentSeatsOf(request).keys()].map((playerId) => [playerId, randomAgent]));
}

/** The updates of every player at the session's revision now. */
function snapshot(
  session: AnySession,
  events: readonly GameEvent[],
  request: StepRequest,
): StepRevision {
  const agents = agentSeatsOf(request);
  return {
    revision: session.revision,
    timeLimit: session.timeLimit,
    updates: session.players.map((playerId) =>
      session.getPlayerUpdate(playerId, events, {
        names: request.names ?? {},
        // A seat that a server agent plays chooses no commands on a screen.
        canAct: !agents.has(playerId),
      }),
    ),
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
