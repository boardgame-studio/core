import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyGame, createFolder, linkPlugin } from '../game-folder.js';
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
        exports: { './presentation': './src/presentation.ts' },
      },
      'plugin.json': {
        manifestVersion: 1,
        id: 'my-cards',
        name: 'My cards',
        description: 'Cards for a test.',
        platform: '^0.0.0',
        assets: 'assets',
      },
      'assets/my+back.svg': IMAGE,
      // It finds its own copy of the SDK first, but the page must contain only one.
      'src/presentation.ts': `
        import { createRandom } from '@boardgame-studio/game-sdk';
        export const BACK: string = 'my-cards:my+back';
        export const getText = (): string => createRandom('text').pick(['Pick three cards']);
      `,
    });
    const studio = await open(await startStudio(folder));
    const { page, game } = studio;
    await startMatch(studio);
    await game.getByText(/^Choose three cards/).waitFor({ state: 'attached' });

    const image = page.waitForResponse(/my\+back\.svg/);
    edit(path.join(folder, 'game.json'), '"plugins": [', '"plugins": ["my-cards", ');
    const adapter = path.join(folder, 'src/presentation/index.ts');
    edit(
      adapter,
      'import type',
      "import { BACK, getText } from 'my-cards/presentation';\nimport type",
    );
    edit(
      adapter,
      'spread: 9 }),',
      'spread: 9 }).map((card) => ({ ...card, back: { asset: BACK } })),',
    );
    edit(adapter, '`Choose three cards', '`${getText()}');
    await game.getByText(/^Pick three cards/).waitFor({ state: 'attached' });
    expect((await image).status()).toBe(200);

    edit(path.join(plugin, 'src/presentation.ts'), 'Pick three', 'Take three');
    await game.getByText(/^Take three cards/).waitFor({ state: 'attached' });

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
