import path from 'node:path';
import { PLATFORM_VERSION } from '@boardgame-studio/studio-project';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder, linkPlugin } from '../../../project/test/game-folder.js';
import { edit, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** The assets of the plugin are images, so that the browser has to load them. */
const IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="84"></svg>';

describe('a plugin in another folder', () => {
  it('adds code and assets, also while the Studio is open', async () => {
    const folder = createFolder();
    copyGame('hearts', folder);
    const plugin = linkPlugin(folder, 'my-cards', {
      'package.json': {
        name: 'my-cards',
        type: 'module',
        exports: { './dom': './src/dom.ts' },
      },
      'plugin.json': {
        manifestVersion: 1,
        id: 'my-cards',
        name: 'My cards',
        description: 'Cards for a test.',
        platform: `^${PLATFORM_VERSION}`,
        levels: ['dom'],
        assets: 'assets',
      },
      'assets/my+back.svg': IMAGE,
      // It finds its own copy of the SDK first, but the page must contain only one.
      'src/dom.ts': `
        import { createRandom } from '@boardgame-studio/sdk';
        export const BACK: string = 'my-cards:my+back';
        export const getText = (): string => createRandom('text').pick(['Pick']);
      `,
    });
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText(/^Choose 3 more cards/).waitFor({ state: 'attached' });

    edit(path.join(folder, 'game.json'), '"plugins": [', '"plugins": ["my-cards", ');
    // The HTML client of Hearts draws the backs of the other hands with the image of the plugin.
    const client = path.join(folder, 'client/dom/src/table.ts');
    edit(
      client,
      "import { STYLES } from './styles.js';",
      "import { STYLES } from './styles.js';\nimport { createImage } from '@boardgame-studio/renderer-kit-dom';\nimport { BACK, getText } from 'my-cards/dom';",
    );
    edit(
      client,
      'return createCardBack(host.assets, {',
      "return createImage(host.assets, BACK, { alt: '' });\n    return createCardBack(host.assets, {",
    );
    edit(client, '`Choose ${', '`${getText()} ${');
    await game.getByText(/^Pick 3 more cards/).waitFor({ state: 'attached' });
    // The size says that it loaded. The answer can be 200, or 304 when the page loaded twice.
    const back = game.locator('img[src*="my+back.svg"]').first();
    await expect
      .poll(() => back.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(60);

    edit(path.join(plugin, 'src/dom.ts'), "['Pick']", "['Take']");
    await game.getByText(/^Take 3 more cards/).waitFor({ state: 'attached' });

    const changed = page.waitForRequest(/my\+back\.svg/);
    edit(path.join(plugin, 'assets/my+back.svg'), '<svg', '<!-- new --><svg');
    await changed;

    edit(path.join(plugin, 'plugin.json'), '"id": "my-cards"', '"id": ""');
    await page
      .getByRole('alert')
      .getByText(/plugin\.json has problems/)
      .waitFor();
    expect(await page.getByRole('alert').count()).toBe(1);
  });
});
