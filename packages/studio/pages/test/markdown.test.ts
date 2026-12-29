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
        items: [
          { content: [{ kind: 'text', text: 'Deploy a card' }], children: [] },
          { content: [{ kind: 'text', text: 'Withdraw' }], children: [] },
        ],
      },
      {
        kind: 'list',
        ordered: true,
        items: [
          { content: [{ kind: 'text', text: 'First' }], children: [] },
          { content: [{ kind: 'text', text: 'Second' }], children: [] },
        ],
      },
      { kind: 'rule' },
    ]);
  });

  it('reads code, also without an end, and leaves it as it is', () => {
    expect(parseMarkdown('Try:\n```ts\nif (a) {\n  *b*\n}\n```\nThen\n```\n# c')).toEqual([
      { kind: 'paragraph', content: [{ kind: 'text', text: 'Try:' }] },
      { kind: 'code', text: 'if (a) {\n  *b*\n}' },
      { kind: 'paragraph', content: [{ kind: 'text', text: 'Then' }] },
      { kind: 'code', text: '# c' },
    ]);
  });

  it('reads quotes, and lists in lists', () => {
    const text = '> Said\n> so\n\n- One\n  1. First\n  2. Second\n\n  More\n- Two';
    const words = (text: string) => [{ kind: 'text', text }];
    expect(parseMarkdown(text)).toEqual([
      { kind: 'quote', children: [{ kind: 'paragraph', content: words('Said so') }] },
      {
        kind: 'list',
        ordered: false,
        items: [
          {
            content: words('One'),
            children: [
              {
                kind: 'list',
                ordered: true,
                items: [
                  { content: words('First'), children: [] },
                  { content: words('Second'), children: [] },
                ],
              },
              { kind: 'paragraph', content: words('More') },
            ],
          },
          { content: words('Two'), children: [] },
        ],
      },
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

  it('leaves names and sums as they are', () => {
    expect(parseInline('max_hand_size is 2 * 3 * 4')).toEqual([
      { kind: 'text', text: 'max_hand_size is 2 * 3 * 4' },
    ]);
  });

  it('keeps HTML as text', () => {
    expect(parseInline('<img src=x onerror=alert(1)>')).toEqual([
      { kind: 'text', text: '<img src=x onerror=alert(1)>' },
    ]);
  });
});
