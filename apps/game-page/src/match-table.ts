import { PlatformError, type GameCommand, type GameEvent } from '@boardgame-studio/game-sdk';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import { LocalRuntime } from '@boardgame-studio/runtime-local';
import {
  createSession,
  rebuildSession,
  type GameSession,
  type ReplayDifference,
  type SavedMatch,
} from '@boardgame-studio/state-engine';
import type {
  CommandProblem,
  MatchPosition,
  MatchReport,
  MatchSettings,
} from '@boardgame-studio/studio-protocol';
import type { AnyAgent } from './agents.js';
import type { AnyAdapter, AnyGame } from './game-modules.js';
import { SightFinder } from './sights.js';

export interface MatchTableOptions {
  readonly stage: HTMLElement;
  /** The name of the game. */
  readonly label: string;
  readonly commit: string | null;
  readonly game: AnyGame;
  readonly adapter: AnyAdapter;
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
  close(): Promise<void>;
}

type AnySession = GameSession<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

/**
 * Starts a match. With `repeat`, it first repeats the commands of that match.
 *
 * Throws a `PlatformError` when the settings do not fit the game.
 */
export async function openMatchTable(
  options: MatchTableOptions,
  settings: MatchSettings,
  repeat: SavedMatch | null,
  viewer: string | null,
): Promise<MatchTable> {
  const { stage, label, game, adapter, agents, assets, onChange, onNotice, onError } = options;
  const { seats } = settings;
  const session = repeat ? repeatMatch(options, repeat) : createMatch(options, settings);
  const { players } = session;
  const track = createTracker(session);
  const sights = new SightFinder(game, players);
  const getSize = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const renderer = new PixiRenderer({
    label,
    assets,
    onError: (error) => {
      onNotice(error.message);
    },
  });
  try {
    const runtime = new LocalRuntime({
      game,
      adapter,
      renderer,
      setup: session,
      screen: getSize(),
      names: Object.fromEntries(
        players.map((id, index) => [id, seats[index]?.name ?? id] as const),
      ),
      agents: Object.fromEntries(
        players.flatMap((id, index) => {
          const agent = seats[index]?.agent ?? null;
          return agent === null ? [] : [[id, findAgent(agents, agent)] as const];
        }),
      ),
      // One developer plays all seats, so nothing must be hidden from them.
      hidesBetweenPlayers: false,
      onChange: () => {
        const { activePlayers, result } = session;
        onChange({
          ...track(),
          saved: session.save(),
          sights: sights.find(session.history),
          actions: Object.fromEntries(
            players.map((id) => [id, [...session.getAvailableActions(id)]]),
          ),
          activePlayers: [...activePlayers],
          result: result && { ...result, winners: [...result.winners] },
          viewer: runtime.viewer,
        });
      },
      onError,
    });
    runtime.setViewer(viewer);
    await renderer.mount(stage);
    runtime.start();
    const observer = new ResizeObserver(() => {
      runtime.resize(getSize());
    });
    observer.observe(stage);
    return {
      setViewer: (next) => {
        runtime.setViewer(next);
      },
      submit(player, command) {
        const result = runtime.submit(player, command);
        if (result?.ok) return null;
        return result?.error ?? { code: 'STOPPED', message: 'The match has stopped.' };
      },
      async close() {
        observer.disconnect();
        runtime.stop();
        await renderer.destroy();
      },
    };
  } catch (error) {
    await renderer.destroy();
    throw error;
  }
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
  { game, commit }: MatchTableOptions,
  { seats, options, seed }: MatchSettings,
): AnySession {
  return createSession(game, {
    players: seats.map((_seat, index) => `player-${index + 1}`),
    options,
    seed,
    allowUndo: true,
    ...(commit !== null && { gameCommit: commit }),
  });
}

function repeatMatch({ game, commit, onNotice }: MatchTableOptions, saved: SavedMatch): AnySession {
  const { session, difference } = rebuildSession(game, saved, { gameCommit: commit ?? undefined });
  if (difference) onNotice(explain(difference, session.revision, saved.revision));
  return session;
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
