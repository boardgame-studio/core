import type { GameCommand, GameEvent, GameMetric } from '@boardgame-studio/sdk';
import { createSession } from '@boardgame-studio/renderer-protocol';
import {
  analyzeSteps,
  getEntryEvents,
  getPlayerUpdate,
  getValidRevisions,
  getViewers,
  MoveLog,
  replayMatch,
  SightFinder,
  viewOf,
  withoutUndone,
  type MatchAnalysis,
  type Replay,
} from '@boardgame-studio/core-engine';
import type { MatchPosition, MatchReport, ToGame } from '@boardgame-studio/studio-protocol';
import { colorSeats, describeLesson, type MatchTableOptions } from './match-table.js';

/** The animation speed for what nobody waits for any more. */
const HURRY = 1000;

export type ReplayMessage = Extract<ToGame, { type: 'replay' }>;

export interface PreparedReplay {
  readonly message: ReplayMessage;
  readonly replay: Replay<unknown, GameCommand, GameEvent>;
}

/** A recorded match with its picture. Nobody can play here. */
export interface ReplayTable {
  /** Shows a revision. It ends after the animation. */
  show(revision: number, speed: number): Promise<void>;
  setViewer(viewer: string | null): void;
  /** Measures the match at each revision, in pieces. `null` when the replay closes meanwhile. */
  analyze(metrics: readonly GameMetric[]): Promise<MatchAnalysis | null>;
  close(): Promise<void>;
}

/** The analysis lets the page do something else after so many milliseconds. */
const PIECE = 30;

/** Throws a `PlatformError` when the saved match does not fit the game. */
export function prepareReplay(
  { game }: Pick<MatchTableOptions, 'game'>,
  message: ReplayMessage,
): PreparedReplay {
  // Only the moves that count.
  const saved = withoutUndone(message.saved);
  const revision =
    saved === message.saved
      ? message.revision
      : getValidRevisions(message.saved.history).findLastIndex((own) => own <= message.revision);
  return { message: { ...message, saved, revision }, replay: replayMatch(game, saved) };
}

export async function openReplayTable(
  {
    stage,
    label,
    game,
    colors: gameColors,
    renderer,
    describeEvent,
    assets,
    soundControl,
    onChange,
    onNotice,
    onError,
  }: MatchTableOptions,
  {
    message: { settings, saved, revision: startRevision, viewer: startViewer },
    replay,
  }: PreparedReplay,
): Promise<ReplayTable> {
  const { steps, warnings, difference } = replay;
  const { players } = saved;
  const viewers = getViewers(game, players);
  const lastRevision = steps.length - 1;
  const names = Object.fromEntries(players.map((id, at) => [id, settings.seats[at]?.name ?? id]));
  const colors = colorSeats(gameColors, players, settings);
  // The rules could not calculate the later events, so they cannot say who sees them either.
  const history = steps.flatMap(({ entry }) => (entry ? [entry] : []));
  const sights = new SightFinder(game, players).find(history);
  const log = new MoveLog(game, describeEvent, names);

  let viewer = '';
  let revision = 0;
  let speed = 1;
  let isOpen = true;
  /** The revisions that the renderer has not shown yet, oldest first. */
  const waiting: number[] = [];
  /** Whether the newest of them is not the next move, so that it has no animation. */
  let isJump = false;
  /** Ends the wait for the update that is on its way to the renderer. */
  let finishShowing: (() => void) | null = null;

  const getPosition = (at: number): MatchPosition | null => {
    const step = steps[at];
    if (!step) return null;
    const { state } = step;
    const views = viewers.map((id) => [id, viewOf(game, state, id)] as const);
    return { revision: at, state, views: Object.fromEntries(views) };
  };

  const report = () => {
    const step = steps[revision];
    const position = getPosition(revision);
    if (!step || !position) return;
    const { activePlayers, result } = step;
    onChange({
      ...position,
      before: getPosition(revision - 1),
      saved,
      sights,
      log: log.write(history, viewer),
      actions: {},
      activePlayers: [...activePlayers],
      result: result && { ...result, winners: [...result.winners] },
      viewer,
      lesson: describeLesson(game, renderer, step.state, viewer),
      undoableSteps: 0,
      isPaused: false,
      usesSound: soundControl.isUsed,
      replay: {
        warnings: [...warnings],
        difference,
        lastRevision,
        // A tutorial keeps its own state around the one of the game, which the metrics do not know.
        canAnalyze: settings.tutorial !== true,
      },
    } satisfies MatchReport);
  };

  const isClosed = () => !isOpen;
  /** A bug in the game must not stop the Studio. */
  const fail = (error: unknown) => {
    // Closing the table also ends a running animation.
    if (!isClosed()) onError(error);
  };
  const attempt = async (work: () => void | Promise<void>) => {
    if (isClosed()) return;
    try {
      await work();
    } catch (error) {
      fail(error);
    }
  };

  // Nobody plays a replay, so the renderer only reports what it has shown.
  const link = createSession<unknown, GameCommand, GameEvent>((message) => {
    if (message.type !== 'shown') return;
    waiting.splice(0, waiting.indexOf(message.revision) + 1);
    if (message.revision === revision) {
      finishShowing?.();
      finishShowing = null;
    }
  });

  /** Sends the current revision to the renderer, and waits until it is shown. */
  const show = (events: readonly GameEvent[]): Promise<void> => {
    const step = steps[revision];
    if (!step) return Promise.resolve();
    // A newer revision ends the wait for an older one.
    finishShowing?.();
    const shown = new Promise<void>((resolve) => {
      finishShowing = resolve;
    });
    waiting.push(revision);
    link.deliver(
      getPlayerUpdate(game, { ...step, revision, events }, viewer, {
        names,
        colors,
        canAct: false,
      }),
    );
    return shown;
  };

  const setViewer = (next: string | null) => {
    void attempt(async () => {
      viewer = next !== null && viewers.includes(next) ? next : (players[0] ?? '');
      const shown = show([]);
      report();
      await shown;
    });
  };

  const running = await renderer.start(
    {
      element: stage,
      label,
      assets,
      // A replay that has gone on does not wait for the animations of earlier moves.
      getAnimationSpeed: () =>
        waiting.length > 1 || (isJump && waiting.length > 0) ? HURRY : speed,
      sound: soundControl.sound,
      reportNotice: onNotice,
      reportError: fail,
    },
    link.session,
  );
  revision = Math.min(startRevision, lastRevision);
  setViewer(startViewer);
  return {
    show: (next, nextSpeed) =>
      attempt(async () => {
        const target = Math.min(Math.max(next, 0), lastRevision);
        // Only a single step forward has an animation.
        const entry = target === revision + 1 ? (steps[target]?.entry ?? null) : null;
        isJump = entry === null && target !== revision;
        revision = target;
        speed = nextSpeed;
        const shown = show(getEntryEvents(entry));
        report();
        await shown;
      }),
    setViewer,
    async analyze(metrics) {
      const work = analyzeSteps(game, players, steps, metrics);
      let start = performance.now();
      while (!isClosed()) {
        const next = work.next();
        if (next.done === true) return next.value;
        if (performance.now() - start < PIECE) continue;
        await new Promise((resolve) => setTimeout(resolve));
        start = performance.now();
      }
      return null;
    },
    async close() {
      isOpen = false;
      finishShowing?.();
      await running.stop();
    },
  };
}
