import marks, { type State } from '@boardgame-studio/core-test-games/marks';
import { defineMetrics } from '@boardgame-studio/sdk';
import { expect, it } from 'vitest';
import {
  analyzeSteps,
  createSession,
  matchAnalysisSchema,
  replayMatch,
  runAnalysis,
} from '../src/index.js';

const place = (cell: number) => ({ type: 'PLACE_MARK' as const, cell });
const metrics = defineMetrics<State, { type: string }>([
  {
    id: 'cells',
    name: 'Cells',
    description: 'The cells of a player.',
    perPlayer: true,
    timeline: true,
    best: 'highest',
    measure: ({ state }, id) => state.board.filter((owner) => owner === id).length,
  },
  {
    id: 'events',
    name: 'Events',
    description: 'All events so far.',
    measure: ({ events }) => events.length,
  },
  {
    id: 'late',
    name: 'Late',
    description: 'Breaks after two events.',
    measure: ({ events }) => {
      if (events.length > 2) throw new Error('No idea.');
      return 1;
    },
  },
]);

/** `p1` and `p2` play, `p2` takes back a move, and `p2` moves again. */
function play() {
  const session = createSession(marks, { players: ['p1', 'p2'], seed: 's', allowUndo: true });
  session.submit('p1', place(4));
  session.submit('p2', place(0));
  session.undo();
  session.submit('p2', place(8));
  session.submit('p1', place(1));
  return session.save();
}

it('measures each revision, and goes back with an undo', () => {
  const saved = play();
  const { steps } = replayMatch(marks, saved);
  const work = analyzeSteps(marks, saved.players, steps, metrics);
  const analysis = runAnalysis(work);
  const valuesOf = (id: string) => analysis.rows.find((row) => row.id === id)?.values;
  expect(analysis.rows.map(({ id }) => id)).toEqual([
    ...['turns', 'commands', 'choices'],
    ...['game.cells', 'game.events', 'game.late'],
  ]);
  expect(valuesOf('turns')?.flat()).toEqual([0, 1, 2, 1, 2, 3]);
  const twice = [
    ...[
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    ...[
      [1, 0],
      [1, 1],
      [2, 1],
    ],
  ];
  expect(valuesOf('commands')).toEqual(twice);
  expect(valuesOf('game.cells')).toEqual(twice);
  expect(valuesOf('game.events')?.flat()).toEqual([0, 1, 2, 1, 2, 3]);
  // Only who is at turn can choose.
  expect(valuesOf('choices')?.slice(0, 3)).toEqual([
    [9, null],
    [null, 8],
    [7, null],
  ]);
  expect(analysis.rows.at(-1)).toMatchObject({
    values: [],
    problem: expect.stringContaining('No idea.') as string,
  });
  expect(matchAnalysisSchema.parse(JSON.parse(JSON.stringify(analysis)))).toEqual(analysis);
});

it('can stop between two revisions', () => {
  const saved = play();
  const work = analyzeSteps(marks, saved.players, replayMatch(marks, saved).steps);
  for (let revision = 0; revision <= saved.revision; revision += 1) {
    expect(work.next().done).toBe(false);
  }
  expect(work.next().done).toBe(true);
});
