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
  write({
    'plugins/playing-cards/package.json': JSON.stringify({ name: `${scope}/plugin-playing-cards` }),
    'plugins/playing-cards/plugin.json': JSON.stringify({ levels: ['core', 'scene'] }),
  });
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
const plugin = 'plugins/playing-cards/src';

describe('package boundaries', () => {
  it.each([
    ['packages/core/engine/src/a.ts', `${scope}/sdk`],
    ['packages/sdk/src/a.ts', 'zod'],
    ['packages/scene/pixi/src/a.ts', `${scope}/scene-contract`],
    ['packages/scene/pixi/src/a.ts', 'pixi.js'],
    [`${game}/rules/a.ts`, `${scope}/sdk`],
    [`${game}/presentation/a.ts`, `${scope}/scene-sdk`],
    [`${game}/rules/a.ts`, `${scope}/plugin-playing-cards/core`],
    [`${game}/presentation/a.ts`, `${scope}/plugin-playing-cards/scene`],
    [`${plugin}/scene/a.ts`, `${scope}/scene-contract`],
    [`${plugin}/core/a.ts`, `${scope}/sdk`],
    ['apps/studio/src/a.ts', 'react'],
  ])('%s may import %s', async (file, imported) => {
    expect(await rulesBrokenBy(file, imported)).toEqual([]);
  });

  it.each([
    ['packages/sdk/src/a.ts', `${scope}/core-engine`, 'layer:sdk'],
    ['packages/sdk/src/a.ts', 'react', 'layer:sdk'],
    ['packages/core/engine/src/a.ts', `${scope}/scene-pixi`, 'layer:core-engine'],
    ['packages/core/engine/src/a.ts', `${scope}/runtime-local`, 'layer:core-engine'],
    ['packages/core/engine/src/a.ts', 'react', 'layer:core-engine'],
    ['packages/core/engine/src/a.ts', 'pixi.js', 'layer:core-engine'],
    ['packages/core/engine/src/a.ts', 'node:fs', 'layer:core-engine'],
    ['packages/scene/pixi/src/a.ts', `${scope}/core-engine`, 'layer:scene-pixi'],
    ['packages/scene/pixi/src/a.ts', `${scope}/sdk`, 'layer:scene-pixi'],
    ['packages/scene/contract/src/a.ts', `${scope}/sdk`, 'layer:scene-contract'],
    [`${game}/rules/a.ts`, `${scope}/core-engine`, 'game:rules'],
    [`${game}/rules/a.ts`, `${scope}/scene-contract`, 'game:rules'],
    [`${game}/presentation/a.ts`, `${scope}/scene-pixi`, 'game:presentation'],
    [`${game}/rules/a.ts`, `${scope}/playing-cards/presentation`, 'game:rules'],
    [`${game}/rules/a.ts`, `${scope}/plugin-playing-cards/scene`, 'game:rules'],
    [`${plugin}/core/a.ts`, `${scope}/scene-contract`, 'plugin:core'],
    [`${plugin}/core/a.ts`, `${scope}/plugin-playing-cards/scene`, 'plugin:core'],
    ['packages/sdk/src/a.ts', '../../../plugins/playing-cards/src/core/index.ts', 'layer:sdk'],
  ])('%s must not import %s', async (file, imported, rule) => {
    expect(await rulesBrokenBy(file, imported)).toEqual([rule]);
  });

  it.each([
    ['packages/scene/pixi/src/a.ts', 'layer:scene-pixi'],
    ['packages/scene/contract/src/a.ts', 'layer:scene-contract'],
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
    write({ 'packages/game-examples/oware/core/src/rules/index.ts': 'export const size = 1;\n' });
    expect(await rulesBrokenBy(`${game}/rules/a.ts`, '../../../oware/src/rules/index.ts')).toEqual([
      'game:rules',
    ]);
  });

  it('checks imports that bring in only types', async () => {
    write({
      'packages/scene/pixi/src/a.ts': `import type { State } from '${scope}/core-engine';\nexport type A = State;\n`,
    });
    expect(await findViolations(root)).toHaveLength(1);
  });

  it('finds circular imports', async () => {
    write({
      'packages/sdk/src/a.ts': "import './b.ts';\n",
      'packages/sdk/src/b.ts': "import './a.ts';\n",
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

  it('finds a plugin of anyone by its plugin.json, and checks its levels', async () => {
    const dice = 'plugins/dice/src';
    write({
      'plugins/dice/package.json': JSON.stringify({ name: '@someone/dice' }),
      'plugins/dice/plugin.json': JSON.stringify({ levels: ['core', 'dom'] }),
      [`${dice}/core/index.ts`]: 'export const sides = 6;\n',
      [`${dice}/dom/index.ts`]:
        "import '../core/index.ts';\nimport '@boardgame-studio/renderer-kit-dom';\n",
    });
    expect(await findViolations(root)).toEqual([]);
    expect(await rulesBrokenBy(`${dice}/dom/b.ts`, `${scope}/scene-contract`)).toEqual([
      'plugin:dom',
    ]);
    expect(await rulesBrokenBy(`${dice}/core/b.ts`, '../dom/index.ts')).toContain('plugin:core');
    expect(await rulesBrokenBy(`${dice}/scene/a.ts`, '../core/index.ts')).toContain(
      'plugin-folder',
    );
  });

  it('keeps a game core away from the pictures of a plugin', async () => {
    write({
      'plugins/dice/package.json': JSON.stringify({ name: '@someone/dice' }),
      'plugins/dice/plugin.json': JSON.stringify({ levels: ['core', 'dom'] }),
      'plugins/dice/src/core/index.ts': 'export {};\n',
      'plugins/dice/src/dom/index.ts': 'export {};\n',
    });
    expect(
      await rulesBrokenBy(`${game}/rules/a.ts`, '../../../../../plugins/dice/src/core/index.ts'),
    ).toEqual([]);
    expect(
      await rulesBrokenBy(`${game}/rules/b.ts`, '../../../../../plugins/dice/src/dom/index.ts'),
    ).toEqual(['game:rules']);
    rmSync(path.join(root, `${game}/rules/b.ts`));
    expect(await rulesBrokenBy(`${game}/rules/c.ts`, '@someone/dice/dom')).toEqual(['game:rules']);
  });

  it('checks the packages of a game in the layout of ADR 9', async () => {
    const gem = 'packages/game-examples/gem-rivals';
    write({
      [`${gem}/core/src/rules/index.ts`]: 'export const size = 1;\n',
      [`${gem}/renderers/shared/src/index.ts`]: "import '../../../core/src/rules/index.ts';\n",
    });
    expect(await findViolations(root)).toEqual([]);
    const broken = (file, imported) => rulesBrokenBy(`${gem}/${file}`, imported);
    expect(await broken('renderers/dom/src/a.ts', `${scope}/renderer-kit-dom`)).toEqual([]);
    expect(await broken('renderers/dom/src/b.ts', '../../shared/src/index.ts')).toEqual([]);
    expect(await broken('renderers/scene/src/a.ts', `${scope}/plugin-playing-cards/scene`)).toEqual(
      [],
    );
    expect(await broken('core/src/rules/b.ts', '../../../renderers/shared/src/index.ts')).toContain(
      'game:core',
    );
    expect(await broken('renderers/shared/src/b.ts', `${scope}/renderer-kit-dom`)).toContain(
      'game:renderers/shared',
    );
    expect(await broken('renderers/dom/src/c.ts', `${scope}/scene-sdk`)).toContain(
      'game:renderers/dom',
    );
  });

  it('finds a package by its name, in any folder of the workspace', async () => {
    write({
      'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n  - packages/core/*\n",
      'packages/core/engine/package.json': JSON.stringify({ name: `${scope}/core-engine` }),
      'packages/core/engine/src/a.ts': `import '${scope}/sdk';\n`,
      'packages/sdk/package.json': JSON.stringify({ name: `${scope}/sdk` }),
      'packages/sdk/src/index.ts': 'export {};\n',
    });
    expect(await findViolations(root)).toEqual([]);
    write({ 'packages/core/engine/src/b.ts': "import 'react';\n" });
    expect((await findViolations(root)).map((message) => message.split(': ')[0])).toEqual([
      'layer:core-engine',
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
