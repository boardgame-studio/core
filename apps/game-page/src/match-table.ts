import {
  PlatformError,
  assignColors,
  guideBot,
  type AnyBot,
  type BotEntry,
  type DescribeEvent,
  type GameCommand,
  type GameEvent,
  type PieceColor,
} from '@boardgame-studio/sdk';
import type { BrowserHost, SoundControl } from '@boardgame-studio/renderer-protocol';
import { startLocalMatch } from '@boardgame-studio/runtime-local';
import {
  createSession,
  getViewers,
  MoveLog,
  rebuildSession,
  restoreSession,
  SightFinder,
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
import type { AnyGame, AnyRenderer } from './game-modules.js';

export interface MatchTableOptions {
  readonly stage: HTMLElement;
  /** The name of the game. */
  readonly label: string;
  readonly commit: string | null;
  readonly game: AnyGame;
  /** The colors that the pieces can have, or none. */
  readonly colors: readonly PieceColor[];
  readonly renderer: AnyRenderer;
  /** The words of the game for the log of moves, or `null` for the default words. */
  readonly describeEvent: DescribeEvent | null;
  readonly bots: ReadonlyMap<string, BotEntry>;
  readonly assets: Readonly<Record<string, string>>;
  readonly soundControl: SoundControl;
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
  readonly colors: Readonly<Record<string, PieceColor>>;
  readonly bots: Readonly<Record<string, AnyBot>>;
  /** What the developer should know about the match. */
  readonly notice: string | null;
}

/**
 * The color of each player. A color that the game no longer has counts as no choice, so that an old
 * match still opens.
 */
export function colorSeats(
  colors: readonly PieceColor[],
  players: readonly string[],
  { seats }: MatchSettings,
): Record<string, PieceColor> {
  const known = new Set(colors.map(({ id }) => id));
  const chosen = players.map((id, index) => {
    const color = seats[index]?.color;
    return [id, color !== undefined && known.has(color) ? color : null] as const;
  });
  return assignColors(colors, players, Object.fromEntries(chosen));
}

/** Throws a `PlatformError` when the settings or the saved match do not fit the game. */
export function prepareMatch(
  options: Pick<MatchTableOptions, 'game' | 'commit' | 'bots' | 'colors'>,
  { settings, from }: Pick<StartMessage, 'settings' | 'from'>,
): PreparedMatch {
  const { session, notice } = createMatch(options, settings, from);
  const seatBot = settings.tutorial ? guideBot : (bot: AnyBot) => bot;
  const seats = session.players.map((id, index) => [id, settings.seats[index]] as const);
  return {
    session,
    notice,
    names: Object.fromEntries(seats.map(([id, seat]) => [id, seat?.name ?? id])),
    colors: colorSeats(options.colors, session.players, settings),
    bots: Object.fromEntries(
      seats.flatMap(([id, seat]) =>
        seat?.bot == null ? [] : [[id, seatBot(findBot(options.bots, seat.bot))] as const],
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
    soundControl,
    onChange,
    onNotice,
    onError,
  }: MatchTableOptions,
  { session, names, colors, bots }: PreparedMatch,
  { viewer, isPaused, botTimeLimit }: Pick<StartMessage, 'viewer' | 'isPaused' | 'botTimeLimit'>,
): Promise<MatchTable> {
  const { players } = session;
  const track = createTracker(session, getViewers(game, players));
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
      colors,
      bots,
      ...(botTimeLimit !== undefined && { botTimeLimit }),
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
      sound: soundControl.sound,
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
      lesson: describeLesson(game, renderer, session.state, runtime.viewer),
      undoableSteps: session.undoableSteps,
      isPaused: runtime.isPaused,
      usesSound: soundControl.isUsed,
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

/** What the viewer reads in a tutorial, for the Studio. */
export function describeLesson(
  game: AnyGame,
  { showsLessons = false }: AnyRenderer,
  state: unknown,
  viewer: string,
): MatchReport['lesson'] {
  const lesson = game.guide?.getLesson(state, viewer);
  if (!lesson) return null;
  const { step, steps, title, text, isOver } = lesson;
  return { step, steps, title, text, isOver, isShown: showsLessons };
}

/** Returns a function that describes the current position and the one before. */
function createTracker(
  session: AnySession,
  viewers: readonly string[],
): () => MatchPosition & Pick<MatchReport, 'before'> {
  let current: MatchPosition | null = null;
  let before: MatchPosition | null = null;
  return () => {
    const { revision, state } = session;
    if (current?.revision !== revision) {
      before = current;
      current = {
        revision,
        state,
        views: Object.fromEntries(viewers.map((id) => [id, session.getPlayerView(id)])),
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

function findBot(bots: ReadonlyMap<string, BotEntry>, id: string): AnyBot {
  const entry = bots.get(id);
  if (!entry) {
    throw new PlatformError('UNKNOWN_BOT', `The game has no bot with the ID "${id}".`);
  }
  return entry.bot;
}
