import { useEffect, useRef, useState } from 'react';
import { useGameApi, type SaveKey } from '../api/client.js';
import type { GameState } from '../game/game-connection.js';
import { createMatchFile } from './match-file.js';

/** How long moves are collected before the Studio writes them, in milliseconds. */
const DELAY = 500;

/**
 * Keeps the running playtest in a file as it goes on, so that it can be continued or watched later,
 * also after the Studio was closed. A match without a move is not kept.
 */
export function useKeptPlaytest({
  playtest,
  settings,
  match,
}: Pick<GameState, 'playtest' | 'settings' | 'match'>): {
  /** Grows with each file that was written. */
  readonly written: number;
  readonly problem: string | null;
} {
  const api = useGameApi();
  const [written, setWritten] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const waiting = useRef<{ readonly key: SaveKey; readonly file: object } | null>(null);

  useEffect(() => {
    if (!playtest || !settings || !match || match.replay || match.revision === 0) return;
    waiting.current = { key: playtest, file: createMatchFile(settings, match) };
  }, [playtest, settings, match]);

  useEffect(() => {
    if (!playtest) return;
    const write = () => {
      const next = waiting.current;
      if (!next) return;
      waiting.current = null;
      api.playtests.write(next.key, next.file).then(
        () => {
          setWritten((count) => count + 1);
          setProblem(null);
        },
        (error: unknown) => {
          setProblem(`This playtest is not kept. ${String(error)}`);
        },
      );
    };
    const timer = setInterval(write, DELAY);
    return () => {
      clearInterval(timer);
      // The last moves, when the designer leaves.
      write();
    };
  }, [api, playtest]);

  return { written, problem };
}
