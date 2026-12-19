import path from 'node:path';
import { ESLint, Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import { determinismRules } from './determinism.js';

const lint = (code) =>
  new Linter().verify(code, [{ rules: determinismRules }]).map(({ ruleId }) => ruleId);

describe('determinism rules', () => {
  it.each([
    'Math.random();',
    'const { random } = Math;',
    'Date.now();',
    'new Date();',
    'performance.now();',
    'crypto.randomUUID();',
    "['b', 'a'].sort((a, b) => a.localeCompare(b));",
    '(1.5).toLocaleString();',
    'new Intl.NumberFormat();',
  ])('forbid %s', (code) => {
    expect(lint(code)).toHaveLength(1);
  });

  it('allow ordinary code', () => {
    expect(lint('Math.max(1, 2); context.random.pick([1]);')).toEqual([]);
  });

  it.each([
    ['packages/game-examples/hearts/core/src/rules/index.ts', true],
    ['packages/core/engine/src/session.ts', true],
    ['packages/game-examples/hearts/renderers/scene/src/index.ts', false],
    ['packages/game-examples/gem-rivals/core/src/rules/index.ts', true],
    ['packages/game-examples/gem-rivals/renderers/shared/src/art.ts', false],
    ['plugins/playing-cards/src/core/index.ts', true],
    ['plugins/playing-cards/src/scene/index.ts', false],
  ])('apply to %s: %s', async (file, applies) => {
    const cwd = path.resolve(import.meta.dirname, '../..');
    const { rules } = await new ESLint({ cwd }).calculateConfigForFile(file);
    expect('no-restricted-globals' in rules).toBe(applies);
  });
});
