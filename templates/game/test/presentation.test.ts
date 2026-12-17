import { checkPresentation } from '@boardgame-studio/testkit';
import { describe, it } from 'vitest';
import adapter from '../src/presentation/index.js';
import game from '../src/rules/index.js';

describe('the picture', () => {
  it('is enough to play complete matches', () => {
    checkPresentation(game, adapter, { matches: 10, options: { target: 20 } });
  });
});
