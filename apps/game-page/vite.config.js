import { defineConfig } from 'vite';
import { sourceAlias } from '../../tooling/vite/source-alias.js';

export default defineConfig({
  // The game and this page must share one copy of the SDK, so it comes from the game.
  resolve: { alias: sourceAlias.filter(({ find }) => !find.test('@boardgame-studio/sdk')) },
  build: {
    outDir: '../../packages/studio/cli/pages/game',
    emptyOutDir: true,
    target: 'es2024',
    minify: false,
    lib: {
      // The worker of the agents is a page of its own, without the DOM.
      entry: { 'game-page': 'src/index.ts', 'agent-worker': 'src/agent-worker.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rolldownOptions: { external: ['@boardgame-studio/sdk'] },
  },
});
