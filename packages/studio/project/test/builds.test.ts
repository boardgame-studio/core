import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BUNDLE_VERSION } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { getVersionFolder, hashBytes, listBuilds, listVersions } from '../src/index.js';
import { createFolder } from './game-folder.js';

/** Writes what the list reads of a build, made on the given day. */
function build(folder: string, version: string, day: number): void {
  const bundle = path.join(folder, '.bgs', version, 'build');
  mkdirSync(bundle, { recursive: true });
  const manifest = {
    bundleVersion: BUNDLE_VERSION,
    id: 'pig',
    version,
    rulesVersion: 1,
    name: 'Pig',
    description: 'Roll the die.',
    players: { min: 2, max: 2 },
    platform: '^0.1.0',
    plugins: [],
    rules: 'rules.js',
    bots: null,
    clients: [],
    assets: {},
    cover: null,
    background: null,
    guides: [],
    capabilities: [],
    tags: [],
    files: { 'rules.js': hashBytes('') },
    contentHash: hashBytes(version),
  };
  const file = path.join(bundle, 'manifest.json');
  writeFileSync(file, JSON.stringify(manifest));
  const time = new Date(2026, 0, day);
  utimesSync(file, time, time);
}

describe('the outputs of a game', () => {
  it('are none before the first one', () => {
    const folder = createFolder();
    expect(listVersions(folder)).toEqual([]);
    expect(listBuilds(folder)).toEqual([]);
  });

  it('have one build for each version, with the newest first', () => {
    const folder = createFolder();
    build(folder, '0.2.0', 1);
    build(folder, '0.1.0', 3);
    build(folder, '0.10.0', 2);
    // A version without a build, a damaged build, and what is no version.
    mkdirSync(path.join(folder, '.bgs/0.3.0/saves'), { recursive: true });
    mkdirSync(path.join(folder, '.bgs/0.4.0/build'), { recursive: true });
    writeFileSync(path.join(folder, '.bgs/0.4.0/build/manifest.json'), '{');
    mkdirSync(path.join(folder, '.bgs/bundle'));
    expect(listBuilds(folder)).toEqual([
      expect.objectContaining({ version: '0.1.0', folder: path.join(folder, '.bgs/0.1.0/build') }),
      expect.objectContaining({ version: '0.10.0' }),
      expect.objectContaining({ version: '0.2.0' }),
    ]);
    expect(listVersions(folder)).toHaveLength(5);
  });

  it('are the same for a game and for a build in its folder', () => {
    const folder = createFolder();
    expect(getVersionFolder(folder)).toBe(path.join(folder, '.bgs/0.0.0'));
    const inside = path.join(folder, '.bgs/0.1.0/build');
    expect(getVersionFolder(inside, '0.1.0')).toBe(path.join(folder, '.bgs/0.1.0'));
    const elsewhere = path.join(folder, 'build');
    expect(getVersionFolder(elsewhere, '0.1.0')).toBe(path.join(elsewhere, '.bgs/0.1.0'));
  });
});
