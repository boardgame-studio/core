import ticTacToe from '@boardgame-studio/example-tic-tac-toe/rules';
import { randomAgent, reject } from '@boardgame-studio/game-sdk';
import { playMatch } from '@boardgame-studio/runtime-headless';
import { describe, expect, it } from 'vitest';
import { expectReplay } from '../src/index.js';

describe('expectReplay', () => {
  it('accepts the same outcome and explains another one', async () => {
    const match = await playMatch(ticTacToe, {
      players: ['ana', 'boris'],
      seed: 'replay',
      agents: () => randomAgent,
    });
    const saved: unknown = JSON.parse(JSON.stringify(match.save()));
    expectReplay(ticTacToe, saved);

    const changed = { ...ticTacToe, version: 2, transition: () => reject('NO', 'Not today.') };
    expect(() => {
      expectReplay(changed, saved);
    }).toThrow(
      /at revision 1: "command" was "accepted" and is now "NO: Not today\."\.\n.*version 2\./,
    );
  });
});
