/**
 * Makes the pages of the website from the guides in docs/, which stay the only source: they are also
 * read on GitHub, and come with the command line.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { toPage } from './guide-page.js';
import { GUIDE_PAGES } from './guides.js';

const root = path.resolve(import.meta.dirname, '../..');
const target = path.join(import.meta.dirname, 'src/content/docs/guides');

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const { file, slug } of GUIDE_PAGES) {
  const text = readFileSync(path.join(root, 'docs', file), 'utf8');
  writeFileSync(path.join(target, `${slug}.md`), toPage(text, file, root));
}
