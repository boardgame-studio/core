import { createHash } from 'node:crypto';
import { z } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { CONTRACT_VERSION, readServedGame, writeServedGame } from '../src/index.js';
import { fromGameSchema, toGameSchema } from '../src/messages.js';

const GAME = {
  platformVersion: '0.1.0',
  origin: 'http://localhost:51234',
  id: 'hearts',
  name: 'Hearts',
};

describe('the contract with the Studio app', () => {
  it('has another version when the messages change', () => {
    const schemas = [toGameSchema, fromGameSchema].map((schema) =>
      z.toJSONSchema(schema, { unrepresentable: 'any', io: 'input' }),
    );
    const messages = createHash('sha256').update(JSON.stringify(schemas)).digest('hex');
    // The messages have changed when this fails. Increase CONTRACT_VERSION if a game with the old
    // ones no longer works, and then write the new hash here.
    expect({ version: CONTRACT_VERSION, messages: messages.slice(0, 16) }).toEqual({
      version: 3,
      messages: '834f06b9b390f8a1',
    });
  });

  it('says where the game is', () => {
    expect(readServedGame(writeServedGame(GAME))).toEqual({ ok: true, game: GAME });
    for (const line of ['', 'Vite is ready', '{"port":1}', 'null']) {
      expect(readServedGame(line)).toBeNull();
    }
  });

  it('says which side to update, also when the rest is different', () => {
    const line = (contract: number) => JSON.stringify({ source: 'bgs serve', contract });
    expect(readServedGame(line(CONTRACT_VERSION - 1))).toMatchObject({
      ok: false,
      problem: expect.stringContaining('Update the game.') as string,
    });
    expect(readServedGame(line(CONTRACT_VERSION + 1))).toMatchObject({
      ok: false,
      problem: expect.stringContaining('Update the Studio.') as string,
    });
    expect(readServedGame(line(CONTRACT_VERSION))).toMatchObject({ ok: false });
  });
});
