import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Test the source of platform packages, so that an old build cannot hide a problem.
    alias: [
      {
        find: /^@boardgame-studio\/example-([a-z-]+)\/(rules|presentation)$/,
        replacement: path.join(import.meta.dirname, 'packages/game-examples/$1/src/$2/index.ts'),
      },
      {
        find: /^@boardgame-studio\/([a-z-]+)$/,
        replacement: path.join(import.meta.dirname, 'packages/$1/src/index.ts'),
      },
    ],
  },
  test: {
    include: [
      '{apps,packages}/*/test/**/*.test.ts',
      'packages/game-examples/*/test/**/*.test.ts',
      'tooling/**/*.test.js',
    ],
  },
});
