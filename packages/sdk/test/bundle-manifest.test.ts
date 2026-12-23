import { describe, expect, it } from 'vitest';
import { nameBundle, parseBundleManifest, type BundleManifest } from '../src/index.js';

const HASH = `sha256-${'A'.repeat(43)}=`;

const manifest: BundleManifest = {
  bundleVersion: 2,
  id: 'hearts',
  rulesVersion: 3,
  name: 'Hearts',
  description: 'Avoid the hearts.',
  players: { min: 3, max: 4 },
  platform: '^0.4.0',
  plugins: [
    { id: 'playing-cards', package: '@boardgame-studio/plugin-playing-cards', version: '0.4.0' },
  ],
  rules: 'rules.js',
  bots: null,
  clients: [{ name: 'Pixi', kind: 'browser', entry: 'clients/pixi/index.js' }],
  assets: { 'playing-cards:back': 'assets/playing-cards/back.svg' },
  guides: [{ title: 'Rules', file: 'assets/guides/docs/rules.md' }],
  capabilities: ['hidden-information'],
  tags: ['cards'],
  files: { 'rules.js': HASH },
  contentHash: `sha256-ab+/${'c'.repeat(39)}=`,
};

describe('the manifest of a bundle', () => {
  it('accepts a manifest of version 2', () => {
    expect(parseBundleManifest(manifest)).toEqual({ ok: true, manifest });
  });

  it('turns version 1, which says `agents`, into version 2', () => {
    const { bots, ...rest } = manifest;
    expect(bots).toBeNull();
    const first = { ...rest, bundleVersion: 1, agents: 'agents.js' };
    const expected = { ok: true, manifest: { ...manifest, bots: 'agents.js' } };
    expect(parseBundleManifest(first)).toEqual(expected);
    expect(parseBundleManifest({ ...first, agentNames: ['greedy'] })).toEqual(expected);
    expect(parseBundleManifest({ ...first, agents: null })).toEqual({ ok: true, manifest });
    expect(parseBundleManifest({ ...manifest, agents: 'agents.js' }).ok).toBe(false);
  });

  it('refuses a version that it does not know, and names both', () => {
    const result = parseBundleManifest({ ...manifest, bundleVersion: 3 });
    expect(result).toEqual({
      ok: false,
      message:
        'The bundle has version 3, and this platform reads versions 1 to 2. Build the game again with this platform.',
    });
  });

  it('refuses paths outside the bundle and wrong hashes', () => {
    const result = parseBundleManifest({
      ...manifest,
      rules: '../rules.js',
      files: { 'rules.js': 'md5-abc' },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain('Expected a path inside the bundle.');
      expect(result.message).toContain('Expected a hash such as "sha256-…".');
    }
  });

  it('names a bundle by its game, rules version and content hash', () => {
    expect(nameBundle(manifest)).toBe('hearts@3+abcccccccccc');
  });
});
