import path from 'node:path';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { sourceAlias } from './tooling/vite/source-alias.js';

const e2eTests = 'packages/*/test/e2e/**/*.test.ts';
const browserTests = '{apps,packages}/*/test/browser/**/*.test.ts';
const rendererTests = 'packages/game-examples/*/renderers/*/test/**/*.test.ts';

export default defineConfig({
  resolve: { alias: sourceAlias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: [
            '{apps,packages}/*/test/**/*.test.ts',
            'packages/{game-examples,plugins}/*/test/**/*.test.ts',
            'tooling/**/*.test.js',
          ],
          exclude: [browserTests, e2eTests],
        },
      },
      {
        extends: true,
        test: { name: 'e2e', include: [e2eTests], testTimeout: 60_000, hookTimeout: 60_000 },
      },
      {
        extends: true,
        // Found early, so that the page does not reload during the first run.
        optimizeDeps: {
          entries: ['packages/*/src/**/*.ts', 'packages/game-examples/*/renderers/*/src/**/*.ts'],
        },
        test: {
          name: 'browser',
          include: [browserTests, rendererTests],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({
              // The same software drawing on every computer keeps the pictures comparable.
              launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
            }),
            expect: {
              toMatchScreenshot: {
                comparatorName: 'pixelmatch',
                // The pictures were made on macOS. Other systems place letters a little differently.
                comparatorOptions: {
                  threshold: 0.2,
                  allowedMismatchedPixelRatio: process.platform === 'darwin' ? 0.001 : 0.01,
                },
                resolveScreenshotPath: ({ root, testFileDirectory, arg, ext }) =>
                  path.join(root, testFileDirectory, '__screenshots__', `${arg}${ext}`),
              },
            },
            viewport: { width: 1280, height: 720 },
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
