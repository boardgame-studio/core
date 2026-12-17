import { defineConfig } from 'vite';
import { sourceAlias } from '../../tooling/vite/source-alias.js';

export default defineConfig({
  resolve: { alias: sourceAlias },
});
