import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../src/guides/markdown.js';

describe('parseMarkdown', () => {
  it('reads headings, paragraphs, lists, and rules', () => {
    const text = [
      '# Rules',
      '',
      'Win two battles',
      'before the other player.',
      '',
      '- Deploy',
      '  a card',
      '- Withdraw',
      '',
      '1. First',
      '2. Second',
      '---',
    ].join('\n');
    expect(parseMarkdown(text)).toEqual([
      { kind: 'heading', level: 1, content: [{ kind: 'text', text: 'Rules' }] },
      {
        kind: 'paragraph',
        content: [{ kind: 'text', text: 'Win two battles before the other player.' }],
      },
      {
        kind: 'list',
        ordered: false,
        items: [[{ kind: 'text', text: 'Deploy a card' }], [{ kind: 'text', text: 'Withdraw' }]],
      },
      {
        kind: 'list',
        ordered: true,
        items: [[{ kind: 'text', text: 'First' }], [{ kind: 'text', text: 'Second' }]],
      },
      { kind: 'rule' },
    ]);
  });

  it('reads tables', () => {
    expect(parseMarkdown('| Card | Strength |\n| --- | ---: |\n| Escort | **1** |')).toEqual([
      {
        kind: 'table',
        head: [[{ kind: 'text', text: 'Card' }], [{ kind: 'text', text: 'Strength' }]],
        rows: [
          [
            [{ kind: 'text', text: 'Escort' }],
            [{ kind: 'bold', children: [{ kind: 'text', text: '1' }] }],
          ],
        ],
      },
    ]);
  });
});

describe('parseInline', () => {
  it('reads images of assets, links, code, bold, and italic', () => {
    expect(parseInline('![Escort](cards/sky-1) see [site](https://a.b) `x` *y* _z_')).toEqual([
      { kind: 'image', alt: 'Escort', asset: 'cards/sky-1' },
      { kind: 'text', text: ' see ' },
      { kind: 'link', href: 'https://a.b', children: [{ kind: 'text', text: 'site' }] },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'x' },
      { kind: 'text', text: ' ' },
      { kind: 'italic', children: [{ kind: 'text', text: 'y' }] },
      { kind: 'text', text: ' ' },
      { kind: 'italic', children: [{ kind: 'text', text: 'z' }] },
    ]);
  });

  it('keeps HTML as text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([
      { kind: 'text', text: '<img src=x onerror=alert(1)>' },
    ]);
  });
});
