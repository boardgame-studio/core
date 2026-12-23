/** What the host of a simulation and its workers share. */
import type { Experiment, MatchRecord } from '@boardgame-studio/runtime-batch';

/** The built modules of a game, by their paths. */
export interface GameFiles {
  readonly rules: string;
  /** `null` when the game has no bots of its own. */
  readonly bots: string | null;
  /** `null` when the game tracks nothing of its own. */
  readonly metrics: string | null;
}

export interface WorkerData {
  readonly files: GameFiles;
  readonly experiment: Experiment;
  /** One number: the next match that no worker has taken. */
  readonly next: Int32Array<SharedArrayBuffer>;
  /** What this worker does, by `SLOT`. The host reads it when the worker does not answer. */
  readonly slots: Int32Array<SharedArrayBuffer>;
}

export const SLOT = {
  /** The match that is running, or `LOADING` before the first, or `DONE` after the last. */
  match: 0,
  /** The commands of that match so far. */
  commands: 1,
} as const;
export const LOADING = -1;
export const DONE = -2;

export type WorkerMessage =
  | { readonly type: 'record'; readonly record: MatchRecord }
  /** The game does not load, or the experiment does not fit it. No match can run. */
  | { readonly type: 'refused'; readonly message: string };
