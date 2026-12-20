import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/** The tests of a renderer run in a real browser, without a window. */
export default defineConfig({
  test: {
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
