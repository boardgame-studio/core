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
    'apps/docs/.astro/',
    'packages/studio/cli/pages/',
    'packages/studio/cli/template/',
    'templates/',
    // Frozen copies of reference games for the tests of the Studio; their types resolve only in a copy.
    'fixtures/games/',
  ]),
  js.configs.recommended,
  {
    files: ['tooling/**/*.js', '*.config.js'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly' } },
  },
  {
    files: ['apps/docs/**/*.js'],
    languageOptions: {
      globals: {
        Response: 'readonly',
        URL: 'readonly',
        document: 'readonly',
        MutationObserver: 'readonly',
      },
    },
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
  {
    files: ['apps/studio/**/*.tsx', 'packages/studio/pages/**/*.tsx'],
    ...reactHooks.configs.flat['recommended-latest'],
  },
  { files: deterministicFiles, rules: determinismRules },
);
