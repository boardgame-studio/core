import { describe, expect, it } from 'vitest';
import { resultFromScores } from '../src/index.js';

describe('resultFromScores', () => {
  it('ranks the highest score first', () => {
    expect(resultFromScores({ ana: 3, boris: 10, ceca: 7 })).toEqual({
      winners: ['boris'],
      ranking: [['boris'], ['ceca'], ['ana']],
      scores: { ana: 3, boris: 10, ceca: 7 },
    });
  });

  it('can rank the lowest score first', () => {
    expect(resultFromScores({ ana: 26, boris: 0, ceca: -5 }, 'lowest').ranking).toEqual([
      ['ceca'],
      ['boris'],
      ['ana'],
    ]);
  });

  it('puts tied players in one group and shares the win between them', () => {
    const result = resultFromScores({ ana: 5, boris: 2, ceca: 5, dule: 2 });
    expect(result.winners).toEqual(['ana', 'ceca']);
    expect(result.ranking).toEqual([
      ['ana', 'ceca'],
      ['boris', 'dule'],
    ]);
  });
});
