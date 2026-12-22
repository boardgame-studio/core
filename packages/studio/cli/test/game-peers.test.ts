import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build, type Rolldown } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { gamePeers, isInside, packageNameOf } from '../src/build/game-peers.js';

const scratch = mkdtempSync(path.join(tmpdir(), 'bgs-peers-'));
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function write(file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function peerLibrary(folder: string, copy: string): void {
  write(path.join(folder, 'package.json'), JSON.stringify({ name: 'peer-lib', type: 'module' }));
  write(path.join(folder, 'index.js'), `export const copy = '${copy}';`);
}

/**
 * A game, and a kit outside its folder that the game links, as `pnpm core:link` does. The kit has
 * `peer-lib` as a peer and its own copy of it, as a package in the core's checkout has.
 */
function linkedGame(): { game: string; entry: string } {
  const kit = path.join(scratch, 'core', 'kit');
  write(
    path.join(kit, 'package.json'),
    JSON.stringify({ name: 'kit', type: 'module', peerDependencies: { 'peer-lib': '1' } }),
  );
  write(
    path.join(kit, 'index.js'),
    `import { copy } from 'peer-lib'; export const kitCopy = copy;`,
  );
  peerLibrary(path.join(kit, 'node_modules', 'peer-lib'), 'the kit');

  const game = path.join(scratch, 'game');
  write(path.join(game, 'package.json'), JSON.stringify({ name: 'game', type: 'module' }));
  peerLibrary(path.join(game, 'node_modules', 'peer-lib'), 'the game');
  symlinkSync(kit, path.join(game, 'node_modules', 'kit'), 'dir');
  const entry = path.join(game, 'main.js');
  write(
    entry,
    `import { kitCopy } from 'kit'; import { copy } from 'peer-lib'; export const copies = [kitCopy, copy];`,
  );
  return { game, entry };
}

async function bundle(game: string, entry: string, withPlugin: boolean): Promise<string> {
  const result = await build({
    configFile: false,
    root: game,
    logLevel: 'silent',
    plugins: withPlugin ? [gamePeers(game, () => [entry])] : [],
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ['es'], fileName: 'main' },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  return outputs
    .flatMap(({ output }) => output)
    .map((chunk) => (chunk.type === 'chunk' ? chunk.code : ''))
    .join('\n');
}

describe('the peers of a linked package', () => {
  const { game, entry } = linkedGame();

  it('come from the game, so the game holds one copy', async () => {
    const code = await bundle(game, entry, true);
    expect(code).toContain('the game');
    expect(code).not.toContain('the kit');
  });

  it('would come from the linked package without the plugin', async () => {
    const code = await bundle(game, entry, false);
    expect(code).toContain('the kit');
    expect(code).toContain('the game');
  });
});

describe('package names and folders', () => {
  it('names the package of a bare specifier', () => {
    expect(packageNameOf('pixi.js')).toBe('pixi.js');
    expect(packageNameOf('pixi.js/unsafe-eval')).toBe('pixi.js');
    expect(packageNameOf('@boardgame-studio/sdk')).toBe('@boardgame-studio/sdk');
    expect(packageNameOf('@boardgame-studio/sdk/testing')).toBe('@boardgame-studio/sdk');
    expect(packageNameOf('./local.js')).toBeNull();
    expect(packageNameOf('/abs/file.js')).toBeNull();
    expect(packageNameOf('node:fs')).toBeNull();
    expect(packageNameOf('\0virtual')).toBeNull();
    expect(packageNameOf('@scope')).toBeNull();
  });

  it('tells whether a file is inside a folder', () => {
    expect(isInside('/a/b/c.js', '/a/b')).toBe(true);
    expect(isInside('/a/b', '/a/b')).toBe(true);
    expect(isInside('/a/bc/d.js', '/a/b')).toBe(false);
    expect(isInside('/x/y.js', '/a/b')).toBe(false);
  });
});
