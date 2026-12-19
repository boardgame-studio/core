import path from 'node:path';
import { folderOf } from '../workspace.js';
const reason = 'Game rules must be deterministic. See docs/ADR/0002-determinism.md.';
const restrict = (items, advice) =>
  items.map((item) => ({ ...item, message: `${advice} ${reason}` }));

/** Forbids the clock, unseeded randomness, and results that depend on the user's language. */
export const determinismRules = {
  'no-restricted-properties': [
    'error',
    ...restrict([{ object: 'Math', property: 'random' }], 'Use context.random.'),
    ...restrict(
      ['localeCompare', 'toLocaleString', 'toLocaleLowerCase', 'toLocaleUpperCase'].map(
        (property) => ({ property }),
      ),
      'Use a function that gives the same result in every language.',
    ),
  ],
  'no-restricted-globals': [
    'error',
    ...restrict([{ name: 'Date' }, { name: 'performance' }], 'Rules never read a clock.'),
    ...restrict([{ name: 'crypto' }], 'Use context.random.'),
    ...restrict([{ name: 'Intl' }], 'Results must not depend on a language.'),
  ],
};

const root = path.resolve(import.meta.dirname, '../..');

/** The code that must be deterministic: the engine, and the rules of games and plugins. */
export const deterministicFiles = [
  ...['sdk', 'core-engine'].map((name) => `${folderOf(root, name)}/src/**/*.ts`),
  'packages/game-examples/*/src/rules/**/*.ts',
  'packages/game-examples/*/core/src/rules/**/*.ts',
  'plugins/*/src/core/**/*.ts',
];
