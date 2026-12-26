// Writes `dist/tools.css` of studio-pages: its whole style, but only for what is inside an element with
// the class `studio-tools`. A page with a look of its own, such as one of the platform, shows the tools
// of a match with it.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const folder = path.resolve(import.meta.dirname, '../../packages/studio/pages');
const style = readFileSync(path.join(folder, 'src/style.css'), 'utf8')
  .replaceAll(/^@import .*;\n/gm, '')
  .replace(/^:root \{/m, ':scope {');
mkdirSync(path.join(folder, 'dist'), { recursive: true });
writeFileSync(
  path.join(folder, 'dist/tools.css'),
  // The list of a dropdown is outside, at the end of the page.
  `@scope (.studio-tools, .select-list) {\n${style}}\n\n/* The game must not take the pointer while it moves over it. */\nbody:has(.edge.dragging) iframe {\n  pointer-events: none;\n}\n`,
);
