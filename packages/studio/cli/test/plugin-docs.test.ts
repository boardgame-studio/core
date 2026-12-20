import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRandom, type GameManifest } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { readPlugins } from '@boardgame-studio/studio-project';
import { createFolder } from '../../project/test/game-folder.js';

const page = path.resolve(import.meta.dirname, '../../../../docs/PLUGINS.md');

/** The files of the example plugin: each code block whose first line names a file of `my-cards/`. */
function readExample(): Map<string, string> {
  const blocks = readFileSync(page, 'utf8').matchAll(/```\w+ my-cards\/(\S+)\n([\s\S]*?)```/g);
  return new Map([...blocks].map(([, file = '', content = '']) => [file, content]));
}

describe('the example plugin of docs/PLUGINS.md', () => {
  it('has all its files on the page', () => {
    expect([...readExample().keys()].sort()).toEqual([
      'package.json',
      'plugin.json',
      'src/core/index.ts',
      'src/dom/index.ts',
    ]);
  });

  it('passes the checks of bgs dev, and its core level works', async () => {
    const game = createFolder();
    const plugin = path.join(game, 'node_modules/my-cards');
    for (const [file, content] of readExample()) {
      mkdirSync(path.dirname(path.join(plugin, file)), { recursive: true });
      writeFileSync(path.join(plugin, file), content);
    }
    mkdirSync(path.join(plugin, 'assets'));
    writeFileSync(
      path.join(plugin, 'assets/back.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );

    const [installed] = readPlugins([game], { plugins: ['my-cards'] } as unknown as GameManifest);
    expect(installed?.manifest).toMatchObject({ id: 'my-cards', levels: ['core', 'dom'] });

    const core = (await import(pathToFileURL(path.join(plugin, 'src/core/index.ts')).href)) as {
      readonly createDeck: (random: ReturnType<typeof createRandom>) => string[];
    };
    const deck = core.createDeck(createRandom('docs'));
    expect(deck).toHaveLength(9);
    expect(new Set(deck).size).toBe(9);
    expect(deck).toContain('moon-2');
  });
});
