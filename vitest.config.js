import path from 'node:path';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { sourceAlias } from './tooling/vite/source-alias.js';
import { listPackages } from './tooling/workspace.js';

/** The folders of the packages, from the workspace, so that a package can be anywhere. */
const folders = listPackages(import.meta.dirname).map(({ folder }) => folder);
const inFolders = (pattern) => folders.map((folder) => `${folder}/${pattern}`);
const e2eTests = inFolders('test/e2e/**/*.test.ts');
const browserTests = inFolders('test/browser/**/*.test.ts');

export default defineConfig({
  resolve: { alias: sourceAlias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: [
            ...inFolders('test/**/*.test.ts'),
            'tooling/**/*.test.js',
            'apps/docs/*.test.js',
          ],
          exclude: [...browserTests, ...e2eTests, '**/node_modules/**'],
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: e2eTests,
          testTimeout: 60_000,
          hookTimeout: 60_000,
          // A page that loads again can take longer than the usual second, such as on GitHub.
          expect: { poll: { timeout: 15_000 } },
        },
      },
      {
        extends: true,
        // Found early, so that the page does not reload during the first run.
        optimizeDeps: {
          entries: folders
            .filter((folder) => folder.startsWith('packages/'))
            .map((folder) => `${folder}/src/**/*.{ts,tsx}`),
        },
        test: {
          name: 'browser',
          include: browserTests,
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
