import marks from '@boardgame-studio/core-test-games/marks';
import { recordInSandbox, RECORD_CONTRACT_VERSION } from '@boardgame-studio/runtime-batch';
import { describe, expect, it } from 'vitest';
import { reportOf } from '../src/report-of.js';

/** A match of the marks game: `p1` and `p2` take turns, and nobody has moved after the undo. */
async function record(last?: number) {
  const { createSession } = await import('@boardgame-studio/core-engine');
  const session = createSession(marks, { players: ['p1', 'p2'], seed: 'a', allowUndo: true });
  session.submit('p1', { type: 'PLACE_MARK', cell: 4 });
  session.submit('p2', { type: 'PLACE_MARK', cell: 0 });
  session.undo();
  const outcome = await recordInSandbox(
    { rules: { default: marks } },
    {
      contractVersion: RECORD_CONTRACT_VERSION,
      kind: 'record',
      match: { savedMatch: JSON.parse(JSON.stringify(session.save())) as unknown },
      ...(last === undefined ? {} : { last }),
    },
  );
  if (!outcome.ok) throw new Error(outcome.failure.message);
  return outcome.recording;
}

describe('the report of a recorded match', () => {
  it('shows one revision of a replay, and the one before', async () => {
    const report = reportOf(await record(), { revision: 1, viewer: 'p2', isReplay: true });
    // The move that was undone does not count, so the replay ends with the one before.
    expect(report).toMatchObject({
      revision: 1,
      before: { revision: 0 },
      viewer: 'p2',
      undoableSteps: 0,
      replay: { lastRevision: 1, difference: null },
    });
    expect(report.log.map(({ revision }) => revision)).toEqual([1]);
    expect(
      reportOf(await record(), { revision: 0, viewer: 'p1', isReplay: true }).before,
    ).toBeNull();
  });

  it('shows the end of a running match, with what can be done', async () => {
    const report = reportOf(await record(2), { revision: 3, viewer: 'p1', isReplay: false });
    expect(report).toMatchObject({
      before: { revision: 2 },
      activePlayers: ['p2'],
      undoableSteps: 1,
      replay: null,
    });
    expect(report.actions.p2).toHaveLength(8);
  });

  it('refuses a revision that is not there', async () => {
    const recording = await record(1);
    expect(() => reportOf(recording, { revision: 1, viewer: 'p1', isReplay: false })).toThrow(
      'no revision 1',
    );
  });
});
