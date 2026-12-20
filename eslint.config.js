import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { deterministicFiles, determinismRules } from './tooling/eslint/determinism.js';

export default defineConfig(
  // The template is a separate project. `pnpm test:template` checks it.
  globalIgnores([
    '**/dist/',
    '**/.tsbuild/',
    '**/coverage/',
    // Bundles that `bgs build` writes.
    '**/.bgs/',
    'packages/studio/cli/pages/',
    'packages/studio/cli/template/',
    'templates/',
    // The games find the types of the platform only in their own install, so `pnpm test:games`
    // lints them after it has installed them.
    ...(process.env.LINT_GAMES ? [] : ['games/']),
    // Frozen copies of reference games for the tests of the Studio; their types resolve only in a copy.
    'fixtures/games/',
  ]),
  js.configs.recommended,
  {
    files: ['tooling/**/*.js', '*.config.js'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  { files: ['apps/studio/**/*.tsx'], ...reactHooks.configs.flat['recommended-latest'] },
  { files: deterministicFiles, rules: determinismRules },
);
