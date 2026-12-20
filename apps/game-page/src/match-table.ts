import {
  PlatformError,
  type DescribeEvent,
  type GameCommand,
  type GameEvent,
} from '@boardgame-studio/sdk';
import type { BrowserHost } from '@boardgame-studio/renderer-protocol';
import { startLocalMatch } from '@boardgame-studio/runtime-local';
import {
  createSession,
  rebuildSession,
  restoreSession,
  type GameSession,
  type ReplayDifference,
} from '@boardgame-studio/core-engine';
import type {
  CommandProblem,
  MatchPosition,
  MatchReport,
  MatchSettings,
  ToGame,
} from '@boardgame-studio/studio-protocol';
import type { AnyAgent } from './agents.js';
import type { AnyGame, AnyRenderer } from './game-modules.js';
import { MoveLog } from './move-log.js';
import { SightFinder } from './sights.js';

export interface MatchTableOptions {
  readonly stage: HTMLElement;
  /** The name of the game. */
  readonly label: string;
  readonly commit: string | null;
  readonly game: AnyGame;
  readonly renderer: AnyRenderer;
  /** The words of the game for the log of moves, or `null` for the default words. */
  readonly describeEvent: DescribeEvent | null;
  readonly agents: ReadonlyMap<string, AnyAgent>;
  readonly assets: Readonly<Record<string, string>>;
  readonly onChange: (report: MatchReport) => void;
  /** Receives what the developer should know, such as a broken asset. */
  readonly onNotice: (message: string) => void;
  /** Receives a bug in the code of the game. The match has stopped then. */
  readonly onError: (error: unknown) => void;
}

/** A running match with its picture. */
export interface MatchTable {
  /** Keeps the picture of one player. With `null`, the picture follows the turns. */
  setViewer(viewer: string | null): void;
  /** Sends a command as any player. Returns why it was refused, or `null`. */
  submit(player: string, command: unknown): CommandProblem | null;
  /** Takes back the last command or timeout. Computer players wait then. */
  undo(): void;
  setPaused(isPaused: boolean): void;
  close(): Promise<void>;
}

export type StartMessage = Extract<ToGame, { type: 'start' }>;

type AnySession = GameSession<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

/** A match that can start. */
export interface PreparedMatch {
  readonly session: AnySession;
  readonly names: Readonly<Record<string, string>>;
  readonly agents: Readonly<Record<string, AnyAgent>>;
  /** What the developer should know about the match. */
  readonly notice: string | null;
}

/** Throws a `PlatformError` when the settings or the saved match do not fit the game. */
export function prepareMatch(
  options: Pick<MatchTableOptions, 'game' | 'commit' | 'agents'>,
  { settings, from }: Pick<StartMessage, 'settings' | 'from'>,
): PreparedMatch {
  const { session, notice } = createMatch(options, settings, from);
  const seats = session.players.map((id, index) => [id, settings.seats[index]] as const);
  return {
    session,
    notice,
    names: Object.fromEntries(seats.map(([id, seat]) => [id, seat?.name ?? id])),
    agents: Object.fromEntries(
      seats.flatMap(([id, seat]) =>
        seat?.agent == null ? [] : [[id, findAgent(options.agents, seat.agent)] as const],
      ),
    ),
  };
}

/** Shows a match, and lets it run. */
export async function openMatchTable(
  {
    stage,
    label,
    game,
    renderer,
    describeEvent,
    assets,
    onChange,
    onNotice,
    onError,
  }: MatchTableOptions,
  { session, names, agents }: PreparedMatch,
  {
    viewer,
    isPaused,
    agentTimeLimit,
  }: Pick<StartMessage, 'viewer' | 'isPaused' | 'agentTimeLimit'>,
): Promise<MatchTable> {
  const { players } = session;
  const track = createTracker(session);
  const sights = new SightFinder(game, players);
  const log = new MoveLog(game, describeEvent, names);
  let report: () => void = () => undefined;
  const match = await startLocalMatch<
    unknown,
    GameCommand,
    GameEvent,
    unknown,
    unknown,
    GameEvent,
    BrowserHost
  >(
    {
      game,
      setup: session,
      names,
      agents,
      ...(agentTimeLimit !== undefined && { agentTimeLimit }),
      // One developer plays all seats, so nothing must be hidden from them.
      hidesBetweenPlayers: false,
      onChange: () => {
        report();
      },
      onNotice,
      onError,
    },
    renderer,
    {
      element: stage,
      label,
      assets,
      getAnimationSpeed: () => 1,
      reportNotice: onNotice,
    },
  );
  const { runtime } = match;
  report = () => {
    const { activePlayers, result } = session;
    onChange({
      ...track(),
      saved: session.save(),
      sights: sights.find(session.history),
      log: log.write(session.history, runtime.viewer),
      actions: Object.fromEntries(players.map((id) => [id, [...session.getAvailableActions(id)]])),
      activePlayers: [...activePlayers],
      result: result && { ...result, winners: [...result.winners] },
      viewer: runtime.viewer,
      undoableSteps: session.undoableSteps,
      isPaused: runtime.isPaused,
      replay: null,
    });
  };
  runtime.setViewer(viewer);
  runtime.setPaused(isPaused);
  report();
  return {
    setViewer: (next) => {
      runtime.setViewer(next);
    },
    submit(player, command) {
      const result = runtime.submit(player, command);
      if (result?.ok) return null;
      return result?.error ?? { code: 'STOPPED', message: 'The match has stopped.' };
    },
    undo() {
      if (session.undoableSteps === 0) return;
      // Without a pause, a computer player would make its move again immediately.
      runtime.setPaused(true);
      runtime.undo();
    },
    setPaused(next) {
      runtime.setPaused(next);
    },
    close: () => match.stop(),
  };
}

/** Returns a function that describes the current position and the one before. */
function createTracker(session: AnySession): () => MatchPosition & Pick<MatchReport, 'before'> {
  let current: MatchPosition | null = null;
  let before: MatchPosition | null = null;
  return () => {
    const { revision, state, players } = session;
    if (current?.revision !== revision) {
      before = current;
      current = {
        revision,
        state,
        views: Object.fromEntries(players.map((id) => [id, session.getPlayerView(id)])),
      };
    }
    return { ...current, before };
  };
}

function createMatch(
  { game, commit }: Pick<MatchTableOptions, 'game' | 'commit'>,
  { seats, options, seed }: MatchSettings,
  from: StartMessage['from'],
): { readonly session: AnySession; readonly notice: string | null } {
  const gameCommit = commit ?? undefined;
  if (from?.how === 'load') return { session: restoreSession(game, from.saved), notice: null };
  if (from) {
    const { session, difference } = rebuildSession(game, from.saved, { gameCommit });
    const { revision } = from.saved;
    return { session, notice: difference && explain(difference, session.revision, revision) };
  }
  const session = createSession(game, {
    players: seats.map((_seat, index) => `player-${index + 1}`),
    options,
    seed,
    allowUndo: true,
    ...(gameCommit !== undefined && { gameCommit }),
  });
  return { session, notice: null };
}

function explain(
  { revision, path, expected, actual }: ReplayDifference,
  reached: number,
  saved: number,
): string {
  if (reached < saved) {
    return `The rules have changed, so the match continues from revision ${reached} of ${saved}. Revision ${revision} does not work any more. ${typeof actual === 'string' ? actual : JSON.stringify(actual)}`;
  }
  return `The rules have changed, so the same commands give another match. The first difference is at revision ${revision}, in "${path}": ${JSON.stringify(expected)} is now ${JSON.stringify(actual)}.`;
}

function findAgent(agents: ReadonlyMap<string, AnyAgent>, name: string): AnyAgent {
  const agent = agents.get(name);
  if (!agent) {
    throw new PlatformError('UNKNOWN_AGENT', `The game has no computer player "${name}".`);
  }
  return agent;
}
