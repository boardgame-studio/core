import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSourceAlias } from './source-alias.js';

let root;
beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'alias-')));
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

function write(files) {
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof source === 'string' ? source : JSON.stringify(source));
  }
}

const resolve = (aliases, specifier) =>
  aliases.find(({ find }) => find.test(specifier))?.replacement.slice(root.length + 1);

describe('the source alias', () => {
  it('leads each export of a package to its source, wherever the package is', () => {
    write({
      'pnpm-workspace.yaml':
        'packages:\n  - apps/*\n  - packages/*/*\n  - packages/game-examples/*/core\n',
      'packages/core/engine/package.json': {
        name: '@boardgame-studio/core-engine',
        exports: { '.': './dist/index.js' },
      },
      'packages/core/engine/src/index.ts': '',
      'packages/games/cards/package.json': {
        name: '@boardgame-studio/plugin-cards',
        exports: { './core': './dist/core/index.js', './dom': './dist/dom/index.js' },
      },
      'packages/games/cards/src/core/index.ts': '',
      'packages/game-examples/pig/core/package.json': {
        name: 'pig',
        exports: { './rules': './dist/rules/index.js' },
      },
      'packages/game-examples/pig/core/src/rules/index.ts': '',
      'apps/studio/package.json': { name: '@boardgame-studio/studio' },
      'apps/studio/src/index.ts': '',
    });
    const aliases = createSourceAlias(root);
    expect(resolve(aliases, '@boardgame-studio/core-engine')).toBe(
      'packages/core/engine/src/index.ts',
    );
    expect(resolve(aliases, '@boardgame-studio/plugin-cards/core')).toBe(
      'packages/games/cards/src/core/index.ts',
    );
    // Without a source file, the package uses its build.
    expect(resolve(aliases, '@boardgame-studio/plugin-cards/dom')).toBeUndefined();
    expect(resolve(aliases, '@boardgame-studio/core-engine/other')).toBeUndefined();
    expect(resolve(aliases, '@boardgame-studio/studio')).toBeUndefined();
    expect(resolve(aliases, 'pig/rules')).toBe(
      'packages/game-examples/pig/core/src/rules/index.ts',
    );
  });
});
