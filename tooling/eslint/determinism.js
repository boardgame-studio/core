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

/** The code that must be deterministic. */
export const deterministicFiles = [
  'packages/{game-sdk,state-engine}/src/**/*.ts',
  'packages/{game-examples,plugins}/*/src/rules/**/*.ts',
];
