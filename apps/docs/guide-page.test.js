import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { toPage } from './guide-page.js';

const root = mkdtempSync(path.join(tmpdir(), 'docs-'));
mkdirSync(path.join(root, 'docs/decisions'), { recursive: true });
writeFileSync(path.join(root, 'docs/BOTS.md'), '# Bots\n\nA bot.\n');
writeFileSync(path.join(root, 'docs/decisions/rules.md'), '# Rules\n');
afterAll(() => {
  rmSync(root, { recursive: true });
});
const bodyOf = (text) => toPage(`# A guide\n\n${text}\n`, 'CLI.md', root).split('---\n\n')[1];

describe('a guide as a page', () => {
  it('has its title and its first sentence above the page', () => {
    const page = toPage(
      '# A guide\n\nIt says `this` in [one](BOTS.md) line. More.\n',
      'X.md',
      root,
    );
    expect(page).toContain('title: "A guide"\ndescription: "It says this in one line."\n');
    expect(page).not.toContain('# A guide');
  });

  it('links to other pages, and to GitHub for what is no page', () => {
    expect(bodyOf('[BOTS.md](BOTS.md), [list](BOTS.md#list)')).toBe(
      '[Bots](/guides/bots/), [list](/guides/bots/#list)\n',
    );
    expect(bodyOf('[decisions/rules.md](decisions/rules.md)')).toBe(
      '[Decision: Rules](https://github.com/boardgame-studio/core/blob/main/docs/decisions/rules.md)\n',
    );
    expect(bodyOf('[why](decisions/rules.md#a)')).toBe(
      '[why](https://github.com/boardgame-studio/core/blob/main/docs/decisions/rules.md#a)\n',
    );
  });

  it('leaves code and other links as they are', () => {
    const text = [
      '`[a](b)` [here](#x) [web](https://example.com)',
      '````md\n```\n[a](b)\n```\n[a](b)\n````',
    ].join('\n\n');
    expect(bodyOf(text)).toBe(`${text}\n`);
  });

  it('refuses a link to a file that is not there, and a guide without a title', () => {
    expect(() => bodyOf('[a](GONE.md)')).toThrow('docs/CLI.md links to GONE.md');
    expect(() => toPage('No title\n', 'X.md', root)).toThrow('docs/X.md');
  });
});
