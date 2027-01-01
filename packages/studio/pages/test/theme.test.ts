import { globSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.resolve(import.meta.dirname, '../src');
const theme = readFileSync(
  createRequire(import.meta.url).resolve('@boardgame-studio/design-system/theme.css'),
  'utf8',
);

describe('the style of the pages', () => {
  it('writes no color, because all are in the design system', () => {
    const files = globSync('**/*.{css,ts,tsx}', { cwd: src });
    const found = files.flatMap((file) =>
      [
        ...readFileSync(path.join(src, file), 'utf8').matchAll(
          /#(?:[\da-f]{6}|[\da-f]{3})\b(?!')|\b(?:rgba?|hsla?|oklch)\([^)]*\)/gi,
        ),
      ].map(([value]) => `${file}: ${value}`),
    );
    expect(found).toEqual([]);
  });

  it('defines every color that the style uses', () => {
    const style = readFileSync(path.join(src, 'style.css'), 'utf8');
    const defined = new Set(
      [...`${theme}${style}`.matchAll(/(--[\w-]+):/g)].map(([, name]) => name),
    );
    const used = [...style.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name);
    expect(used.filter((name) => !defined.has(name) && !name?.startsWith('--radix-'))).toEqual([]);
  });
});
