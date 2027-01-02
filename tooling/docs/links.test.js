import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

const withoutCode = (text) => text.replace(/^```.*?^```$/gms, '');
/** A link inside `code` is an example. */
const withoutExamples = (text) => withoutCode(text).replace(/`[^`\n]*`/g, '');

/** The name that GitHub gives to a heading. */
const anchor = (heading) =>
  heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replaceAll(' ', '-');

function findBrokenLinks(file, text = readFileSync(path.join(root, file), 'utf8')) {
  return [...withoutExamples(text).matchAll(/\]\(([^)\s]+)\)/g)]
    .map(([, link]) => link)
    .filter((link) => {
      if (/^[a-z]+:/.test(link)) return false;
      const [place, heading] = link.split('#');
      const target = place ? path.resolve(root, path.dirname(file), place) : path.join(root, file);
      if (!existsSync(target)) return true;
      if (!heading || !target.endsWith('.md')) return false;
      const page = place ? readFileSync(target, 'utf8') : text;
      const headings = [...withoutCode(page).matchAll(/^#+ (.+)$/gm)];
      return !headings.some(([, title]) => anchor(title) === heading);
    });
}

const files = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'],
  {
    cwd: root,
    encoding: 'utf8',
  },
)
  .trim()
  .split('\n')
  // The links of the website are addresses. Its build checks them.
  .filter((file) => !file.startsWith('apps/docs/src/content/'))
  // The guides of the test games show images by the ID of an asset.
  .filter((file) => !/CHANGELOG|^\.changeset|^fixtures\/games/.test(file))
  .filter((file) => existsSync(path.join(root, file)));

describe('the links between documents', () => {
  it.each(files)('of %s lead somewhere', (file) => {
    expect(findBrokenLinks(file)).toEqual([]);
  });

  it('are really checked', () => {
    const text = '[a](NOTHING.md) [b](GAME_SDK.md#nothing) [c](GAME_SDK.md#the-idea) [d](#gone)';
    expect(findBrokenLinks('docs/TEST.md', text)).toEqual([
      'NOTHING.md',
      'GAME_SDK.md#nothing',
      '#gone',
    ]);
  });
});
