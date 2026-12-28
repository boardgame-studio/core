import { getValidRevisions } from '@boardgame-studio/core-engine';
import type { Recording } from '@boardgame-studio/runtime-batch';
import type { MatchPosition, MatchReport } from '@boardgame-studio/studio-protocol';

/**
 * The report of a match at one revision, from its recording: what the tools show. A page that does not
 * run the rules gets the recording from a sandbox.
 */
export function reportOf(
  recording: Recording,
  {
    revision,
    viewer,
    isReplay,
    isPaused = false,
  }: {
    /** One that the recording has. */
    revision: number;
    /** The player whose picture is on the screen. */
    viewer: string;
    /** A running match has only its last revisions, and what each player can do. */
    isReplay: boolean;
    isPaused?: boolean;
  },
): MatchReport {
  const { saved, first, steps, sights, log, actions, warnings, difference } = recording;
  const positionAt = (at: number): MatchPosition | null => {
    const step = steps[at - first];
    if (!step) return null;
    const views = Object.entries(step.seen).map(([id, { view }]) => [id, view] as const);
    return { revision: at, state: step.state, views: Object.fromEntries(views) };
  };
  const position = positionAt(revision);
  const step = steps[revision - first];
  if (!position || !step) throw new Error(`The recording has no revision ${revision}.`);
  const { activePlayers, result } = step;
  return {
    ...position,
    before: positionAt(revision - 1),
    saved,
    sights: sights.map((events) => events.map(({ all, partly }) => ({ all, partly }))),
    log: (log[viewer] ?? []).map((entry) => ({ ...entry })),
    activePlayers: [...activePlayers],
    actions: Object.fromEntries(Object.entries(actions).map(([id, list]) => [id, [...list]])),
    result: result && { ...result, winners: [...result.winners] },
    viewer,
    lesson: null,
    undoableSteps: !isReplay && saved.allowUndo ? getValidRevisions(saved.history).length - 1 : 0,
    isPaused,
    usesSound: false,
    replay: isReplay
      ? {
          warnings: [...warnings],
          difference,
          lastRevision: first + steps.length - 1,
          canAnalyze: false,
        }
      : null,
  };
}
