import { createSession, replayMatch, restoreSession } from '@boardgame-studio/core-engine';
import { defineTutorial, findTutorial, guideBot, teachGame } from '@boardgame-studio/sdk';
import marks from '@boardgame-studio/core-test-games/marks';
import { describe, expect, it } from 'vitest';
import { checkGame, checkTutorial } from '../src/index.js';

const tutorial = defineTutorial(marks, {
  steps: [
    {
      title: 'The middle',
      text: 'The middle is part of four lines. Take it.',
      hints: { chosen: 'Now confirm.' },
      allow: ({ cell }) => cell === 4,
    },
    { title: 'A corner', text: 'Take a corner.', allow: ({ cell }) => cell === 0 },
    { title: 'Win', text: 'Complete your line.' },
  ],
  others: ({ view, step }) =>
    step === 2 && view.board[1] === null ? { type: 'PLACE_MARK', cell: 1 } : null,
  end: { title: 'Well done', text: 'You know the game.' },
});
const start = () =>
  createSession(teachGame(marks, tutorial), { players: ['a', 'b'], seed: 's', allowUndo: true });

describe('a game that teaches', () => {
  it('keeps the rules of the platform, like any game', () => {
    checkGame(teachGame(marks, tutorial));
  });

  it('offers only the move of the step, and refuses the others', () => {
    const session = start();
    expect(session.getAvailableActions('a')).toEqual([{ type: 'PLACE_MARK', cell: 4 }]);
    expect(session.submit('a', { type: 'PLACE_MARK', cell: 0 })).toMatchObject({
      ok: false,
      error: { code: 'LESSON' },
    });
    session.submit('a', { type: 'PLACE_MARK', cell: 4 });
    expect(session.getAvailableActions('b')).toEqual([{ type: 'PLACE_MARK', cell: 1 }]);
    expect(session.submit('b', { type: 'PLACE_MARK', cell: 8 }).ok).toBe(false);
  });

  it('gives the lesson only to the learner', () => {
    const session = start();
    expect(session.getPlayerUpdate('b')).not.toHaveProperty('lesson');
    expect(session.getPlayerUpdate('a').lesson).toEqual({
      step: 1,
      steps: 3,
      title: 'The middle',
      text: 'The middle is part of four lines. Take it.',
      hints: { chosen: 'Now confirm.' },
      isOver: false,
    });
  });

  it('changes the text only when it is the turn of the learner', () => {
    const session = start();
    session.submit('a', { type: 'PLACE_MARK', cell: 4 });
    expect(session.getPlayerUpdate('a').lesson?.step).toBe(1);
    session.submit('b', { type: 'PLACE_MARK', cell: 1 });
    expect(session.getPlayerUpdate('a').lesson?.step).toBe(2);
  });

  it('goes back a step with undo, continues when it is saved, and can be watched again', () => {
    const taught = teachGame(marks, tutorial);
    const session = start();
    session.submit('a', { type: 'PLACE_MARK', cell: 4 });
    session.submit('b', { type: 'PLACE_MARK', cell: 1 });
    expect(session.getPlayerUpdate('a').lesson?.step).toBe(2);
    const saved = session.save();
    expect(restoreSession(taught, saved).getPlayerUpdate('a').lesson?.step).toBe(2);
    expect(replayMatch(taught, saved).difference).toBeNull();
    expect(() => restoreSession(marks, saved)).toThrow('not of "marks"');
    session.undo(2);
    expect(session.getPlayerUpdate('a').lesson?.step).toBe(1);
  });

  it('keeps the last step until the end, and then shows its text', () => {
    const session = start();
    for (const [player, cell] of [
      ['a', 4],
      ['b', 1],
      ['a', 0],
      ['b', 2],
    ] as const) {
      expect(session.submit(player, { type: 'PLACE_MARK', cell }).ok).toBe(true);
    }
    expect(session.getAvailableActions('a')).toHaveLength(5);
    session.submit('a', { type: 'PLACE_MARK', cell: 8 });
    expect(session.getPlayerUpdate('a').lesson).toMatchObject({ title: 'Well done', isOver: true });
  });

  it('lets a bot follow the tutorial, also one that plans its own moves', async () => {
    const bot = guideBot({ chooseCommand: () => ({ type: 'OWN_PLAN' }) });
    const choice = { playerId: 'b', view: null, random: undefined as never };
    const only = { type: 'ONLY' };
    expect(await bot.chooseCommand({ ...choice, actions: [only] })).toBe(only);
    expect(await bot.chooseCommand({ ...choice, actions: [only, only] })).toEqual({
      type: 'OWN_PLAN',
    });
  });
});

describe('checkTutorial', () => {
  it('returns the moves, so that a test can compare them with the texts', () => {
    const [first = []] = checkTutorial(marks, tutorial);
    expect(first.slice(0, 3).map(({ step, command }) => [step, command.cell])).toEqual([
      [1, 4],
      [2, 1],
      [2, 0],
    ]);
    expect(first[0]?.before.board[4]).toBeNull();
    expect(first[0]?.after.board[4]).toBe('ana');
  });

  it('finds a step that no move fits', () => {
    const steps = [{ title: 'Stuck', text: 'Play.', allow: () => false }];
    expect(() => checkTutorial(marks, { steps })).toThrow('No legal move of the learner fits');
  });

  it('finds a move of another player that is not legal', () => {
    const others = () => ({ type: 'PLACE_MARK' as const, cell: 4 });
    expect(() => checkTutorial(marks, { ...tutorial, others })).toThrow('is no legal move');
  });

  it('finds steps that nobody gets to', () => {
    const steps = Array.from({ length: 6 }, () => ({ title: 'More', text: 'Play.' }));
    expect(() => checkTutorial(marks, { steps })).toThrow(/ended at step \d of 6/);
  });
});

describe('the module of a tutorial', () => {
  it('must be a tutorial with texts', () => {
    expect(findTutorial(null)).toBeNull();
    expect(findTutorial({ default: tutorial })).toBe(tutorial);
    expect(() => findTutorial({})).toThrow('defineTutorial');
    expect(() => findTutorial({ default: { steps: [] } })).toThrow('1 to 100 steps');
    expect(() => findTutorial({ default: { steps: [{ title: 'A' }] } })).toThrow('Step 1');
  });

  it('must fit the players of the game', () => {
    expect(() => defineTutorial(marks, { ...tutorial, players: 3 })).toThrow('3 players');
  });
});
