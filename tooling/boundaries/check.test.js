import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findViolations } from './check.js';
import { layers } from './layers.js';

let root;
beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'boundaries-')));
});
afterEach(() => {
  rmSync(root, { recursive: true });
});

function write(files) {
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, source);
  }
}

/** Returns the names of the broken rules for one file with the given import. */
async function rulesBrokenBy(file, imported) {
  write({ [file]: `import '${imported}';\n` });
  return (await findViolations(root)).map((message) => message.split(': ')[0]);
}

const scope = '@boardgame-studio';
const game = 'packages/game-examples/hearts/src';
const plugin = 'packages/plugins/playing-cards/src';

describe('package boundaries', () => {
  it.each([
    ['packages/state-engine/src/a.ts', `${scope}/game-sdk`],
    ['packages/game-sdk/src/a.ts', 'zod'],
    ['packages/renderer-pixi/src/a.ts', `${scope}/presentation-contract`],
    ['packages/renderer-pixi/src/a.ts', 'pixi.js'],
    [`${game}/rules/a.ts`, `${scope}/game-sdk`],
    [`${game}/presentation/a.ts`, `${scope}/presentation-sdk`],
    [`${game}/rules/a.ts`, `${scope}/playing-cards/rules`],
    [`${game}/presentation/a.ts`, `${scope}/playing-cards/presentation`],
    [`${plugin}/presentation/a.ts`, `${scope}/presentation-contract`],
    ['apps/studio/src/a.ts', 'react'],
  ])('%s may import %s', async (file, imported) => {
    expect(await rulesBrokenBy(file, imported)).toEqual([]);
  });

  it.each([
    ['packages/game-sdk/src/a.ts', `${scope}/state-engine`, 'layer:game-sdk'],
    ['packages/game-sdk/src/a.ts', 'react', 'layer:game-sdk'],
    ['packages/state-engine/src/a.ts', `${scope}/renderer-pixi`, 'layer:state-engine'],
    ['packages/state-engine/src/a.ts', `${scope}/runtime-local`, 'layer:state-engine'],
    ['packages/state-engine/src/a.ts', 'react', 'layer:state-engine'],
    ['packages/state-engine/src/a.ts', 'pixi.js', 'layer:state-engine'],
    ['packages/state-engine/src/a.ts', 'node:fs', 'layer:state-engine'],
    ['packages/renderer-pixi/src/a.ts', `${scope}/state-engine`, 'layer:renderer-pixi'],
    ['packages/renderer-pixi/src/a.ts', `${scope}/game-sdk`, 'layer:renderer-pixi'],
    ['packages/presentation-contract/src/a.ts', `${scope}/game-sdk`, 'layer:presentation-contract'],
    [`${game}/rules/a.ts`, `${scope}/state-engine`, 'game:rules'],
    [`${game}/rules/a.ts`, `${scope}/presentation-contract`, 'game:rules'],
    [`${game}/presentation/a.ts`, `${scope}/renderer-pixi`, 'game:presentation'],
    [`${game}/rules/a.ts`, `${scope}/playing-cards/presentation`, 'game:rules'],
    [`${plugin}/rules/a.ts`, `${scope}/presentation-contract`, 'plugin:rules'],
  ])('%s must not import %s', async (file, imported, rule) => {
    expect(await rulesBrokenBy(file, imported)).toEqual([rule]);
  });

  it.each([
    ['packages/renderer-pixi/src/a.ts', 'layer:renderer-pixi'],
    ['packages/presentation-contract/src/a.ts', 'layer:presentation-contract'],
    ['apps/studio/src/a.ts', 'app-imports-game'],
  ])('%s must not import a game', async (file, rule) => {
    write({ [`${game}/rules/index.ts`]: 'export const game = 1;\n' });
    const imported = path.posix.relative(path.posix.dirname(file), `${game}/rules/index.ts`);
    expect(await rulesBrokenBy(file, imported)).toEqual([rule]);
  });

  it('lets the presentation use the rules, but not the reverse', async () => {
    write({ [`${game}/rules/index.ts`]: 'export const size = 1;\n' });
    expect(await rulesBrokenBy(`${game}/presentation/a.ts`, '../rules/index.ts')).toEqual([]);
    write({ [`${game}/presentation/view.ts`]: 'export const view = 1;\n' });
    expect(await rulesBrokenBy(`${game}/rules/b.ts`, '../presentation/view.ts')).toEqual([
      'game:rules',
    ]);
  });

  it('keeps games apart from each other', async () => {
    write({ 'packages/game-examples/oware/src/rules/index.ts': 'export const size = 1;\n' });
    expect(await rulesBrokenBy(`${game}/rules/a.ts`, '../../../oware/src/rules/index.ts')).toEqual([
      'game:rules',
    ]);
  });

  it('checks imports that bring in only types', async () => {
    write({
      'packages/renderer-pixi/src/a.ts': `import type { State } from '${scope}/state-engine';\nexport type A = State;\n`,
    });
    expect(await findViolations(root)).toHaveLength(1);
  });

  it('finds circular imports', async () => {
    write({
      'packages/game-sdk/src/a.ts': "import './b.ts';\n",
      'packages/game-sdk/src/b.ts': "import './a.ts';\n",
    });
    const violations = await findViolations(root);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.every((message) => message.startsWith('no-circular'))).toBe(true);
  });

  it('rejects a package that is not registered', async () => {
    write({ 'packages/new-package/src/index.ts': 'export {};\n' });
    expect(await findViolations(root)).toEqual([
      expect.stringContaining('unregistered-package: packages/new-package'),
    ]);
  });

  it('finds a package by its name, in any folder of the workspace', async () => {
    write({
      'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n  - packages/core/*\n",
      'packages/core/engine/package.json': JSON.stringify({ name: `${scope}/state-engine` }),
      'packages/core/engine/src/a.ts': `import '${scope}/game-sdk';\n`,
      'packages/game-sdk/package.json': JSON.stringify({ name: `${scope}/game-sdk` }),
      'packages/game-sdk/src/index.ts': 'export {};\n',
    });
    expect(await findViolations(root)).toEqual([]);
    write({ 'packages/core/engine/src/b.ts': "import 'react';\n" });
    expect((await findViolations(root)).map((message) => message.split(': ')[0])).toEqual([
      'layer:state-engine',
    ]);
    write({
      'packages/core/new/package.json': JSON.stringify({ name: `${scope}/core-new` }),
      'packages/core/new/src/index.ts': 'export {};\n',
    });
    expect(await findViolations(root)).toContainEqual(
      expect.stringContaining(
        'unregistered-package: packages/core/new (@boardgame-studio/core-new)',
      ),
    );
  });

  it('allows no circular dependency between packages', () => {
    const visit = (name, trail) => {
      expect(trail, `${[...trail, name].join(' -> ')} is circular`).not.toContain(name);
      // A renderer of an example game also names its game, which is not a layer.
      for (const next of layers[name]?.platform ?? []) visit(next, [...trail, name]);
    };
    for (const name of Object.keys(layers)) visit(name, []);
  });
});

describe('core compiler options', () => {
  it.each(['document.title', 'window.name', 'process.env', 'setTimeout(() => {}, 1)'])(
    'reject %s',
    (expression) => {
      const config = path.resolve(import.meta.dirname, '../typescript/core.json');
      const { options } = ts.parseJsonConfigFileContent(
        ts.readConfigFile(config, ts.sys.readFile).config,
        ts.sys,
        path.dirname(config),
      );
      write({ 'a.mts': `export const a = ${expression};\n` });
      const program = ts.createProgram([path.join(root, 'a.mts')], { ...options, noEmit: true });
      const messages = program
        .getSemanticDiagnostics()
        .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'));
      expect(messages).toEqual([expect.stringMatching(/^Cannot find name/)]);
    },
  );
});
