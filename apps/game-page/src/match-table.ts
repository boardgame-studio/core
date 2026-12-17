import { PlatformError } from '@boardgame-studio/game-sdk';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import { LocalRuntime } from '@boardgame-studio/runtime-local';
import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import type { AnyAgent } from './agents.js';
import type { AnyAdapter, AnyGame } from './game-modules.js';

export interface MatchTableOptions {
  readonly stage: HTMLElement;
  /** The name of the game. */
  readonly label: string;
  readonly game: AnyGame;
  readonly adapter: AnyAdapter;
  readonly agents: ReadonlyMap<string, AnyAgent>;
  readonly assets: Readonly<Record<string, string>>;
  readonly onChange: (report: MatchReport) => void;
  /** Receives a bug in the code of the game. The match has stopped then. */
  readonly onError: (error: unknown) => void;
}

/** A running match with its picture. */
export interface MatchTable {
  close(): Promise<void>;
}

/** Starts a match. Throws a `PlatformError` when the settings do not fit the game. */
export async function openMatchTable(
  { stage, label, game, adapter, agents, assets, onChange, onError }: MatchTableOptions,
  { seats, options, seed }: MatchSettings,
  commit: string | null,
): Promise<MatchTable> {
  const players = seats.map((_seat, index) => `player-${index + 1}`);
  const getSize = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const renderer = new PixiRenderer({ label, assets, onError });
  try {
    const runtime = new LocalRuntime({
      game,
      adapter,
      renderer,
      setup: {
        players,
        options,
        seed,
        allowUndo: true,
        ...(commit !== null && { gameCommit: commit }),
      },
      screen: getSize(),
      names: Object.fromEntries(seats.map(({ name }, index) => [players[index] ?? '', name])),
      agents: Object.fromEntries(
        seats.flatMap(({ agent }, index) =>
          agent === null ? [] : [[players[index] ?? '', findAgent(agents, agent)]],
        ),
      ),
      // One developer plays all seats, so nothing must be hidden from them.
      hidesBetweenPlayers: false,
      onChange: () => {
        const { session, viewer } = runtime;
        const { activePlayers, result } = session;
        onChange({
          saved: session.save(),
          activePlayers: [...activePlayers],
          result: result && { ...result, winners: [...result.winners] },
          viewer,
        });
      },
      onError,
    });
    await renderer.mount(stage);
    runtime.start();
    const observer = new ResizeObserver(() => {
      runtime.resize(getSize());
    });
    observer.observe(stage);
    return {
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

function findAgent(agents: ReadonlyMap<string, AnyAgent>, name: string): AnyAgent {
  const agent = agents.get(name);
  if (!agent)
    throw new PlatformError('UNKNOWN_AGENT', `The game has no computer player "${name}".`);
  return agent;
}
