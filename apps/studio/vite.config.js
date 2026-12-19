import { defineConfig } from 'vite';
import { sourceAlias } from '../../tooling/vite/source-alias.js';

export default defineConfig({
  // The local server of the CLI serves the files here.
  base: '/bgs/studio/',
  resolve: { alias: sourceAlias },
  build: { outDir: '../../packages/studio/cli/pages/studio', emptyOutDir: true, target: 'es2024' },
});
