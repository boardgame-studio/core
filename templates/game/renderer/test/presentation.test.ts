import { checkPresentation } from '@boardgame-studio/core-testkit';
import { describe, it } from 'vitest';
import game from 'my-game/rules';
import adapter from '../src/adapter.js';

describe('the picture', () => {
  it('is enough to play complete matches', () => {
    checkPresentation(game, adapter, { matches: 10, options: { target: 20 } });
  });
});
