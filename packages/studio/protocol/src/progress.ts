import { z } from '@boardgame-studio/sdk';

const count = z.int().min(0);
const progressSchema = z.object({
  source: z.literal('bgs simulate'),
  /** How many matches are over, of `matches`. */
  done: count,
  matches: count,
  /** How many of them failed. */
  failed: count,
  /** About how long the rest takes, in milliseconds, or `null` before the first match is over. */
  left: z.number().min(0).nullable(),
  /** How many matches are over in each thread. Each one takes the next match that is free. */
  threads: z.array(count).min(1).readonly(),
});

/** How far a simulation is. */
export type SimulationProgress = Omit<z.infer<typeof progressSchema>, 'source'>;

/** The line that `bgs simulate --progress` prints while it plays. */
export function writeSimulationProgress(progress: SimulationProgress): string {
  return JSON.stringify({ source: 'bgs simulate', ...progress });
}

/** Reads a line of `bgs simulate --progress`. Returns `null` for any other line. */
export function readSimulationProgress(line: string): SimulationProgress | null {
  if (!line.startsWith('{')) return null;
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }
  const read = progressSchema.safeParse(data);
  if (!read.success) return null;
  const { done, matches, failed, left, threads } = read.data;
  return { done, matches, failed, left, threads };
}
