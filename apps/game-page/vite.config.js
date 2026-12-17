import { defineConfig } from 'vite';
import { sourceAlias } from '../../tooling/vite/source-alias.js';

export default defineConfig({
  // The game and this page must share one copy of the SDK, so it comes from the game.
  resolve: { alias: sourceAlias.filter(({ find }) => !find.test('@boardgame-studio/game-sdk')) },
  build: {
    outDir: '../../packages/cli/pages/game',
    emptyOutDir: true,
    target: 'es2024',
    minify: false,
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'game-page.js' },
    rolldownOptions: { external: ['@boardgame-studio/game-sdk'] },
  },
});
