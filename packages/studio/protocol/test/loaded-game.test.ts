import { parseManifest, PlatformError, randomAgent } from '@boardgame-studio/sdk';
import { RENDERER_PROTOCOL_VERSION } from '@boardgame-studio/renderer-protocol';
import { describe, expect, it } from 'vitest';
import { checkGame, checkRenderer } from '../src/index.js';

const parsed = parseManifest({
  manifestVersion: 1,
  name: 'Marks',
  description: 'A test game.',
  platform: '^0.0.0',
  rules: 'core/src/rules.ts',
  agents: 'core/src/agents.ts',
});
if (!parsed.ok) throw new Error(parsed.message);
const { manifest } = parsed;
const game = { id: 'marks', setup: () => ({}) };
const describeEvent = () => 'Something happened.';

describe('checkGame', () => {
  it('describes the game, its agents and its words for the log', () => {
    const careful = { chooseCommand: () => ({ type: 'WAIT' }) };
    const loaded = checkGame({
      manifest,
      rules: { default: game, describeEvent },
      agents: { careful, randomAgent, VERSION: 1 },
    });
    expect(loaded.manifest).toBe(manifest);
    expect(loaded.game).toBe(game);
    expect([...loaded.agents.keys()]).toEqual(['careful', 'randomAgent']);
    expect(loaded.describeEvent).toBe(describeEvent);
  });

  it('asks a game.json of version 1 to move to version 2', () => {
    const { notices } = checkGame({ manifest, rules: { default: game }, agents: null });
    expect(notices).toEqual([
      'game.json uses version 1. Set "manifestVersion" to 2, and add "id": "marks".',
    ]);
  });

  it('needs the same ID in game.json and in the rules', () => {
    const named = (id: string) => ({ ...manifest, manifestVersion: 2 as const, id });
    const ok = checkGame({ manifest: named('marks'), rules: { default: game }, agents: null });
    expect(ok.notices).toEqual([]);
    expect(() =>
      checkGame({ manifest: named('crosses'), rules: { default: game }, agents: null }),
    ).toThrow('game.json names the game "crosses", and its rules name it "marks".');
  });

  it('has no agents and the default words when the game has none', () => {
    const loaded = checkGame({ manifest, rules: { default: game }, agents: null });
    expect(loaded.agents.size).toBe(0);
    expect(loaded.describeEvent).toBeNull();
  });

  it.each([{}, { default: null }, { default: { id: 'marks' } }])(
    'refuses rules without a game definition: %o',
    (rules) => {
      const check = () => checkGame({ manifest, rules, agents: null });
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
