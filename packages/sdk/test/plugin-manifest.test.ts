import { describe, expect, it } from 'vitest';
import { parsePluginManifest } from '../src/index.js';

const minimal = {
  manifestVersion: 1,
  id: 'playing-cards',
  name: 'Playing cards',
  description: 'A deck of 52 cards.',
  platform: '^0.1.0',
  levels: ['core'],
};

describe('parsePluginManifest', () => {
  it('accepts a minimal manifest, and one with every field', () => {
    expect(parsePluginManifest(minimal)).toEqual({ ok: true, manifest: minimal });
    const complete = { ...minimal, $schema: 'https://example.com/schema.json', assets: 'assets' };
    expect(parsePluginManifest(complete)).toEqual({ ok: true, manifest: complete });
  });

  it.each([
    ['id', 'Playing Cards'],
    ['id', 'cards:french'],
    ['platform', 'latest'],
    ['assets', '../images'],
    ['manifestVersion', 2],
    ['levels', []],
    ['levels', ['core', 'core']],
    ['levels', ['Scene']],
  ])('names the field when %s is %j', (field, value) => {
    const result = parsePluginManifest({ ...minimal, [field]: value });
    expect(result.ok ? '' : result.message).toContain(`at ${field}`);
  });
});
