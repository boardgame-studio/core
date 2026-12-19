import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import type { GamePresentationModel } from '@boardgame-studio/presentation-contract';
import { buildModel } from '@boardgame-studio/presentation-sdk';
import { replayMatch, type Replay } from '@boardgame-studio/state-engine';
import type { MatchPosition, MatchReport, ToGame } from '@boardgame-studio/studio-protocol';
import type { MatchTableOptions } from './match-table.js';
import { MoveLog } from './move-log.js';
import { SightFinder } from './sights.js';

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
  close(): Promise<void>;
}

/** Throws a `PlatformError` when the saved match does not fit the game. */
export function prepareReplay(
  { game }: Pick<MatchTableOptions, 'game'>,
  message: ReplayMessage,
): PreparedReplay {
  return { message, replay: replayMatch(game, message.saved) };
}

export async function openReplayTable(
  { stage, label, game, adapter, assets, onChange, onNotice, onError }: MatchTableOptions,
  {
    message: { settings, saved, revision: startRevision, viewer: startViewer },
    replay,
  }: PreparedReplay,
): Promise<ReplayTable> {
  const { steps, warnings, difference } = replay;
  const { players } = saved;
  const lastRevision = steps.length - 1;
  const names = Object.fromEntries(players.map((id, at) => [id, settings.seats[at]?.name ?? id]));
  // The rules could not calculate the later events, so they cannot say who sees them either.
  const history = steps.flatMap(({ entry }) => (entry ? [entry] : []));
  const sights = new SightFinder(game, players).find(history);
  const log = new MoveLog(game, adapter, names);
  const renderer = new PixiRenderer({
    label,
    assets,
    onError: (error) => {
      onNotice(error.message);
    },
  });

  let viewer = '';
  let revision = 0;
  let model: GamePresentationModel | null = null;
  let isOpen = true;

  const getPosition = (at: number): MatchPosition | null => {
    const step = steps[at];
    if (!step) return null;
    const { state } = step;
    const views = players.map((id) => [id, game.getPlayerView(state, id)] as const);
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
      undoableSteps: 0,
      isPaused: false,
      replay: { warnings: [...warnings], difference, lastRevision },
    } satisfies MatchReport);
  };

  const render = async (events: readonly GameEvent[]) => {
    const step = steps[revision];
    if (!step) return;
    const input = {
      playerId: viewer,
      view: game.getPlayerView(step.state, viewer),
      actions: [],
      interaction: adapter.initialInteraction,
      pendingCommand: null,
      activePlayers: step.activePlayers,
      result: step.result,
      names,
      screen: { width: stage.clientWidth, height: stage.clientHeight },
    };
    const previous = model;
    const next = buildModel(adapter, input, revision);
    model = next;
    const visible = events.flatMap((event) => game.getPlayerEvent(event, viewer) ?? []);
    const effect =
      previous && visible.length > 0
        ? (adapter.mapEvents?.(visible, { previous, next, input }) ?? null)
        : null;
    await renderer.render(next, effect);
  };

  const isClosed = () => !isOpen;
  /** A bug in the game must not stop the Studio. */
  const attempt = async (work: () => void | Promise<void>) => {
    if (isClosed()) return;
    try {
      await work();
    } catch (error) {
      // Closing the table also ends a running animation.
      if (!isClosed()) onError(error);
    }
  };

  const setViewer = (next: string | null) => {
    void attempt(async () => {
      viewer = next !== null && players.includes(next) ? next : (players[0] ?? '');
      const shown = render([]);
      report();
      await shown;
    });
  };

  const observer = new ResizeObserver(() => {
    void attempt(() => {
      renderer.resize({ width: stage.clientWidth, height: stage.clientHeight });
      return render([]);
    });
  });

  try {
    await renderer.mount(stage);
  } catch (error) {
    await renderer.destroy();
    throw error;
  }
  revision = Math.min(startRevision, lastRevision);
  setViewer(startViewer);
  observer.observe(stage);
  return {
    show: (next, speed) =>
      attempt(async () => {
        const target = Math.min(Math.max(next, 0), lastRevision);
        // Only a single step forward has an animation.
        const entry = target === revision + 1 ? steps[target]?.entry : null;
        revision = target;
        renderer.setAnimationSpeed(speed);
        const shown = render(entry && entry.kind !== 'undo' ? entry.events : []);
        report();
        await shown;
      }),
    setViewer,
    async close() {
      isOpen = false;
      observer.disconnect();
      await renderer.destroy();
    },
  };
}
