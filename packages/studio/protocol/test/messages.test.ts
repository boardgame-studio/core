import { describe, expect, it } from 'vitest';
import { readMessageFromGame, readMessageToGame, wrapMessage, type ToGame } from '../src/index.js';

describe('messages', () => {
  it('arrive as they were sent', () => {
    const message: ToGame = {
      type: 'start',
      settings: { seats: [{ name: 'Ana', agent: null }], options: {}, seed: 's' },
      from: null,
      viewer: null,
      isPaused: false,
      renderer: 'Cards',
    };
    expect(readMessageToGame(wrapMessage(message))).toEqual({ ok: true, message });
  });

  it('ignore data from something else', () => {
    for (const data of [null, 'text', { type: 'leave' }, { source: 'react-devtools' }]) {
      expect(readMessageToGame(data)).toBeNull();
    }
  });

  it('are refused with another version, or with wrong content', () => {
    const wrapped = wrapMessage({ type: 'leave' });
    expect(readMessageToGame({ ...wrapped, version: 99 })).toMatchObject({
      ok: false,
      problem: expect.stringContaining('different versions') as string,
    });
    expect(readMessageFromGame(wrapped)).toMatchObject({ ok: false });
    expect(readMessageToGame({ ...wrapped, message: { type: 'start' } })).toMatchObject({
      ok: false,
    });
  });
});
