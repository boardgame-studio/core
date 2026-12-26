import { execFileSync } from 'node:child_process';
import { linkSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashBytes, packBuild, readInside } from '../src/index.js';
import { createFolder } from './game-folder.js';

const SECRET = 'the secret of the developer';
const isWindows = process.platform === 'win32';

/** A game with a build in its folder, and a file of the developer beside it. */
function createBuild() {
  const parent = createFolder();
  const secret = path.join(parent, 'secret.txt');
  writeFileSync(secret, SECRET);
  const game = path.join(parent, 'game');
  const build = path.join(game, '.bgs/0.1.0/build');
  mkdirSync(path.join(build, 'assets'), { recursive: true });
  const write = (file: string, text: string) => {
    writeFileSync(path.join(build, file), text);
    return [file, hashBytes(text)] as const;
  };
  const files = Object.fromEntries([write('assets/a.txt', 'art'), write('rules.js', 'rules')]);
  const manifest = {
    bundleVersion: 3,
    id: 'dice',
    name: 'Dice',
    description: 'A game.',
    version: '0.1.0',
    rulesVersion: 1,
    players: { min: 2, max: 2 },
    platform: '^0.1.0-next.5',
    rules: 'rules.js',
    bots: null,
    clients: [],
    cover: null,
    background: null,
    assets: {},
    plugins: [],
    guides: [],
    capabilities: [],
    tags: [],
    files,
    contentHash: hashBytes('content'),
  };
  const writeManifest = (change: object = {}) => {
    writeFileSync(path.join(build, 'manifest.json'), JSON.stringify({ ...manifest, ...change }));
  };
  writeManifest();
  return { game, build, secret, files, writeManifest, pack: () => packBuild(game, build, game) };
}

describe('packing a build', () => {
  it('takes the files of the manifest and the charts, and nothing else', async () => {
    const { game, build, pack } = createBuild();
    writeFileSync(path.join(build, 'extra.txt'), 'extra');
    expect((await pack()).analytics).toBeNull();
    writeFileSync(path.join(game, 'analytics.json'), '{ "version": 1 }');
    const packed = await pack();
    expect(Object.keys(packed.files).sort()).toEqual(['assets/a.txt', 'manifest.json', 'rules.js']);
    expect(Buffer.from(packed.files['rules.js'] ?? '', 'base64').toString()).toBe('rules');
    expect(packed).toMatchObject({ manifest: { id: 'dice' }, analytics: '{ "version": 1 }' });
  });

  it('refuses a file that is not the one of the build', async () => {
    const { build, pack } = createBuild();
    writeFileSync(path.join(build, 'rules.js'), 'other rules');
    await expect(pack()).rejects.toThrow('rules.js has changed since the build');
    rmSync(path.join(build, 'rules.js'));
    await expect(pack()).rejects.toThrow('lacks the file rules.js');
  });

  it.skipIf(isWindows)('never sends another file of the developer', async () => {
    const asset = createBuild();
    rmSync(path.join(asset.build, 'assets/a.txt'));
    symlinkSync(asset.secret, path.join(asset.build, 'assets/a.txt'));
    await expect(asset.pack()).rejects.toThrow('assets/a.txt is a link');

    // A second name of the same file is no link, but its bytes are not those of the manifest.
    const hard = createBuild();
    rmSync(path.join(hard.build, 'rules.js'));
    linkSync(hard.secret, path.join(hard.build, 'rules.js'));
    await expect(hard.pack()).rejects.toThrow('has changed since the build');

    const outside = createBuild();
    outside.writeManifest({
      files: { ...outside.files, '../../../../secret.txt': hashBytes(SECRET) },
    });
    await expect(outside.pack()).rejects.toThrow(/not valid|not in the folder/);

    const charts = createBuild();
    symlinkSync(charts.secret, path.join(charts.game, 'analytics.json'));
    await expect(charts.pack()).rejects.toThrow('analytics.json is a link');
    rmSync(path.join(charts.game, 'analytics.json'));
    writeFileSync(path.join(charts.game, 'analytics.json'), SECRET);
    await expect(charts.pack()).rejects.toThrow(/^(?!.*secret).*not valid JSON\.$/);

    const moved = createBuild();
    const away = path.join(path.dirname(moved.game), 'away');
    renameSync(path.join(moved.game, '.bgs'), away);
    symlinkSync(away, path.join(moved.game, '.bgs'));
    await expect(moved.pack()).rejects.toThrow('is behind a link');
  });
});

describe('reading inside a folder', () => {
  it('stays there, and has a limit', async () => {
    const { game } = createBuild();
    writeFileSync(path.join(game, 'a.json'), '12345');
    expect((await readInside(game, 'a.json', 5))?.toString()).toBe('12345');
    expect(await readInside(game, 'b.json', 5)).toBeNull();
    await expect(readInside(game, 'a.json', 4)).rejects.toThrow('too large');
    await expect(readInside(game, '.bgs', 5)).rejects.toThrow();
    await expect(readInside(game, '../secret.txt', 500)).rejects.toThrow('not in the folder');
    await expect(readInside(game, '.', 500)).rejects.toThrow('not in the folder');
  });

  it.skipIf(isWindows)('does not wait for a pipe', async () => {
    const { game } = createBuild();
    execFileSync('mkfifo', [path.join(game, 'pipe')]);
    await expect(readInside(game, 'pipe', 5)).rejects.toThrow('not a file');
  });
});
