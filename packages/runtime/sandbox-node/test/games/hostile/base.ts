import marks from '@boardgame-studio/core-test-games/marks';

type Marks = typeof marks;

/** The marks game with some of its functions replaced, as a hostile designer could write it. */
export function variant(change: Partial<Record<keyof Marks, unknown>>): Marks {
  return { ...marks, ...change } as Marks;
}

export { marks };
