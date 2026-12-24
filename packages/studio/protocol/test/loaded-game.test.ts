import { parseManifest, PlatformError, randomBot, type GameManifest } from '@boardgame-studio/sdk';
import { RENDERER_PROTOCOL_VERSION } from '@boardgame-studio/renderer-protocol';
import { describe, expect, it } from 'vitest';
import { checkGame, checkRenderer } from '../src/index.js';

const parsed = parseManifest({
  manifestVersion: 2,
  id: 'marks',
  name: 'Marks',
  description: 'A test game.',
  platform: '^0.0.0',
  rules: 'core/src/rules.ts',
  agents: 'core/src/bots.ts',
});
if (!parsed.ok) throw new Error(parsed.message);
const manifest: GameManifest = {
  ...parsed.manifest,
  rules: 'core/src/rules.ts',
  clients: [],
  guides: [],
};
const game = { id: 'marks', players: { min: 2, max: 2 }, setup: () => ({}) };
const describeEvent = () => 'Something happened.';

describe('checkGame', () => {
  it('describes the game, its bots and its words for the log', () => {
    const careful = { chooseCommand: () => ({ type: 'WAIT' }) };
    const loaded = checkGame({
      manifest,
      rules: { default: game, describeEvent },
      bots: { careful, randomBot, VERSION: 1 },
    });
    expect(loaded.manifest).toBe(manifest);
    expect(loaded.game).toBe(game);
    expect([...loaded.bots.keys()]).toEqual(['careful', 'randomBot']);
    expect(loaded.describeEvent).toBe(describeEvent);
  });

  it('says how to move an older game.json to version 3', () => {
    const noticesOf = (changes: Partial<typeof manifest>) =>
      checkGame({ manifest: { ...manifest, ...changes }, rules: { default: game }, bots: null })
        .notices;
    expect(noticesOf({})).toEqual([
      'game.json uses version 2. Set "manifestVersion" to 3 and rename "agents" to "bots".',
    ]);
    expect(noticesOf({ manifestVersion: 1, id: undefined })).toEqual([
      'game.json uses version 1. Set "manifestVersion" to 3, add "id": "marks" and rename "agents" to "bots".',
    ]);
    expect(noticesOf({ manifestVersion: 3 })).toEqual([]);
    expect(noticesOf({ manifestVersion: 4 })).toEqual([]);
  });

  it('needs the same ID in game.json and in the rules', () => {
    const named = (id: string) => ({ ...manifest, id });
    expect(() =>
      checkGame({ manifest: named('crosses'), rules: { default: game }, bots: null }),
    ).toThrow('game.json names the game "crosses", and its rules name it "marks".');
  });

  it('needs a color for each player, when the game has colors', () => {
    const colors = [
      { id: 'red', name: 'Red', value: '#e53935' },
      { id: 'blue', name: 'Blue', value: '#1e88e5' },
    ];
    const check = (count: number) => () =>
      checkGame({
        manifest: { ...manifest, colors: colors.slice(0, count) },
        rules: { default: game },
        bots: null,
      });
    expect(check(1)).toThrow('game.json has 1 colors, and 2 players can play.');
    expect(check(2)).not.toThrow();
  });

  it('has no bots and the default words when the game has none', () => {
    const loaded = checkGame({ manifest, rules: { default: game }, bots: null });
    expect(loaded.bots.size).toBe(0);
    expect(loaded.describeEvent).toBeNull();
  });

  it.each([{}, { default: null }, { default: { id: 'marks' } }])(
    'refuses rules without a game definition: %o',
    (rules) => {
      const check = () => checkGame({ manifest, rules, bots: null });
      expect(check).toThrow(PlatformError);
      expect(check).toThrow(
        'The default export of "core/src/rules.ts" must be the game definition',
      );
    },
  );
});

describe('checkRenderer', () => {
  const start = () => Promise.resolve({ stop: () => Promise.resolve() });

  it('returns a renderer of this version of the protocol', () => {
    const renderer = { protocol: RENDERER_PROTOCOL_VERSION, start };
    expect(checkRenderer('HTML', { default: renderer })).toBe(renderer);
  });

  it('refuses a module without a renderer', () => {
    expect(() => checkRenderer('HTML', { default: { start } })).toThrow(
      'The default export of the client "HTML" must be a renderer from "defineRenderer".',
    );
  });

  it('refuses a renderer of another version of the protocol', () => {
    const old = { protocol: RENDERER_PROTOCOL_VERSION + 1, start };
    expect(() => checkRenderer('HTML', { default: old })).toThrow(/speaks version/);
  });

  it('explains what changed for a renderer of version 1', () => {
    expect(() => checkRenderer('HTML', { default: { protocol: 1, start } })).toThrow(
      /speaks version 1 .* Version 2 gives each command an ID/,
    );
  });
});
