import { describe, expect, it } from 'vitest';
import {
  contentOfBundle,
  nameBundle,
  parseBundleManifest,
  type BundleManifest,
} from '../src/index.js';

const HASH = `sha256-${'A'.repeat(43)}=`;

const manifest: BundleManifest = {
  bundleVersion: 3,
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
  cover: null,
  background: null,
  guides: [{ title: 'Rules', file: 'assets/guides/docs/rules.md' }],
  capabilities: ['hidden-information'],
  tags: ['cards'],
  files: { 'rules.js': HASH },
  contentHash: `sha256-ab+/${'c'.repeat(39)}=`,
};

describe('the manifest of a bundle', () => {
  it('accepts a manifest of version 3', () => {
    expect(parseBundleManifest(manifest)).toEqual({ ok: true, manifest });
  });

  it('turns versions 1 and 2 into version 3', () => {
    const { bots, cover, background, ...rest } = manifest;
    expect([bots, cover, background]).toEqual([null, null, null]);
    const second = { ...rest, bundleVersion: 2, bots };
    expect(parseBundleManifest(second)).toEqual({ ok: true, manifest });
    expect(parseBundleManifest({ ...second, cover: null }).ok).toBe(false);
    const first = { ...rest, bundleVersion: 1, agents: 'agents.js' };
    const expected = { ok: true, manifest: { ...manifest, bots: 'agents.js' } };
    expect(parseBundleManifest(first)).toEqual(expected);
    expect(parseBundleManifest({ ...first, agentNames: ['greedy'] })).toEqual(expected);
    expect(parseBundleManifest({ ...first, agents: null })).toEqual({ ok: true, manifest });
    expect(parseBundleManifest({ ...manifest, agents: 'agents.js' }).ok).toBe(false);
  });

  it('refuses a version that it does not know, and names both', () => {
    const result = parseBundleManifest({ ...manifest, bundleVersion: 4 });
    expect(result).toEqual({
      ok: false,
      message:
        'The bundle has version 4, and this platform reads versions 1 to 3. Build the game again with this platform.',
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

  it('hashes the whole manifest, and before version 3 only the files', () => {
    const { contentHash, ...content } = manifest;
    const text = contentOfBundle(manifest);
    expect(text).not.toContain(contentHash);
    expect(JSON.parse(text)).toEqual(content);
    // The order of the keys says nothing, and the order of the clients does.
    const turned = Object.fromEntries(Object.entries(manifest).reverse());
    expect(contentOfBundle(turned)).toBe(text);
    expect(contentOfBundle({ ...manifest, contentHash: 'another' })).toBe(text);
    expect(contentOfBundle({ ...manifest, description: 'New.' })).not.toBe(text);
    const files = { 'rules.js': 'b', 'bots.js': 'a' };
    expect(contentOfBundle({ ...manifest, bundleVersion: 2, files })).toBe(
      '{"bots.js":"a","rules.js":"b"}',
    );
  });

  it('names a bundle by its game, version and content hash', () => {
    expect(nameBundle(manifest)).toBe('hearts@3+abcccccccccc');
    expect(nameBundle({ ...manifest, version: '1.2.0' })).toBe('hearts@1.2.0+abcccccccccc');
    expect(parseBundleManifest({ ...manifest, version: '1.2.0' }).ok).toBe(true);
    expect(parseBundleManifest({ ...manifest, version: '1.2' }).ok).toBe(false);
  });
});
