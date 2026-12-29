/**
 * Reads the Markdown of a guide into blocks. It knows the parts that rules need: headings,
 * paragraphs, lists, tables, quotes, images, bold, italic, and code. It never passes HTML through, so a
 * guide cannot run a script in the Studio.
 */

export type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bold'; readonly children: readonly Inline[] }
  | { readonly kind: 'italic'; readonly children: readonly Inline[] }
  | { readonly kind: 'code'; readonly text: string }
  /** `asset` is the ID of an image asset of the game. */
  | { readonly kind: 'image'; readonly alt: string; readonly asset: string }
  | { readonly kind: 'link'; readonly href: string; readonly children: readonly Inline[] };

export interface ListItem {
  readonly content: readonly Inline[];
  /** What is indented below it, such as another list. */
  readonly children: readonly Block[];
}

export type Block =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly content: readonly Inline[] }
  | { readonly kind: 'paragraph'; readonly content: readonly Inline[] }
  | {
      readonly kind: 'list';
      readonly ordered: boolean;
      readonly items: readonly ListItem[];
    }
  | {
      readonly kind: 'table';
      readonly head: readonly (readonly Inline[])[];
      readonly rows: readonly (readonly (readonly Inline[])[])[];
    }
  | { readonly kind: 'code'; readonly text: string }
  | { readonly kind: 'quote'; readonly children: readonly Block[] }
  | { readonly kind: 'rule' };

const LIST_ITEM = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const QUOTE = /^\s*>\s?/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;

export function parseMarkdown(text: string): Block[] {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      index++;
      continue;
    }
    const fence = FENCE.exec(line)?.[1];
    if (fence !== undefined) {
      const code: string[] = [];
      index++;
      // A text that is not complete yet has no end of the code.
      while (index < lines.length && !(lines[index] ?? '').trim().startsWith(fence)) {
        code.push(lines[index] ?? '');
        index++;
      }
      index++;
      blocks.push({ kind: 'code', text: dedent(code).join('\n') });
      continue;
    }
    if (QUOTE.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && QUOTE.test(lines[index] ?? '')) {
        quote.push((lines[index] ?? '').replace(QUOTE, ''));
        index++;
      }
      blocks.push({ kind: 'quote', children: parseMarkdown(quote.join('\n')) });
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = (heading[1]?.length ?? 1) as 1 | 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, content: parseInline(heading[2] ?? '') });
      index++;
      continue;
    }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) {
      blocks.push({ kind: 'rule' });
      index++;
      continue;
    }
    if (line.trim().startsWith('|') && TABLE_RULE.test(lines[index + 1] ?? '')) {
      const head = splitRow(line);
      const rows: (readonly Inline[])[][] = [];
      index += 2;
      while (index < lines.length && (lines[index] ?? '').trim().startsWith('|')) {
        rows.push(splitRow(lines[index] ?? ''));
        index++;
      }
      blocks.push({ kind: 'table', head, rows });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      const [, indent = '', number] = item;
      const items: ListItem[] = [];
      while (index < lines.length) {
        const next = LIST_ITEM.exec(lines[index] ?? '');
        // One that is less indented belongs to the list around this one.
        if (!next || (next[1] ?? '').length < indent.length) break;
        if ((next[2] === undefined) !== (number === undefined)) break;
        index++;
        const below: string[] = [];
        while (index < lines.length && isInside(lines, index, indent.length)) {
          below.push(lines[index] ?? '');
          index++;
        }
        items.push(parseItem(next[3] ?? '', below));
      }
      blocks.push({ kind: 'list', ordered: number !== undefined, items });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length) {
      const next = lines[index] ?? '';
      if (next.trim() === '' || /^#{1,4}\s/.test(next) || LIST_ITEM.test(next)) break;
      if (FENCE.test(next) || QUOTE.test(next)) break;
      if (next.trim().startsWith('|') && TABLE_RULE.test(lines[index + 1] ?? '')) break;
      paragraph.push(next.trim());
      index++;
    }
    blocks.push({ kind: 'paragraph', content: parseInline(paragraph.join(' ')) });
  }
  return blocks;
}

/** Whether a line belongs to the item of a list that starts after `indent` spaces. */
function isInside(lines: readonly string[], index: number, indent: number): boolean {
  const line = lines[index] ?? '';
  if (line.trim() !== '') return indentOf(line) > indent;
  // An empty line does when the text after it does.
  const next = lines.slice(index).find((other) => other.trim() !== '');
  return next !== undefined && indentOf(next) > indent;
}

/** The lines right below an item go on with its text. What follows are blocks of their own. */
function parseItem(first: string, below: readonly string[]): ListItem {
  const end = below.findIndex((line) =>
    [/^\s*$/, LIST_ITEM, FENCE, QUOTE].some((other) => other.test(line)),
  );
  const count = end === -1 ? below.length : end;
  const text = [first, ...below.slice(0, count).map((line) => line.trim())].join(' ');
  return {
    content: parseInline(text),
    children: parseMarkdown(dedent(below.slice(count)).join('\n')),
  };
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/** Removes the spaces that all lines start with. */
function dedent(lines: readonly string[]): string[] {
  const indents = lines.filter((line) => line.trim() !== '').map(indentOf);
  const indent = Math.min(...indents);
  return indents.length === 0 ? [...lines] : lines.map((line) => line.slice(indent));
}

function splitRow(line: string): Inline[][] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => parseInline(cell.trim()));
}

const INLINE =
  /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*(.+?)\*\*|\*(?!\s)(.+?)(?<!\s)\*|(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)/g;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > end) parts.push({ kind: 'text', text: text.slice(end, match.index) });
    const [whole, alt, asset, label, href, code, bold, star, underscore] = match;
    if (asset !== undefined) parts.push({ kind: 'image', alt: alt ?? '', asset });
    else if (label !== undefined && href !== undefined) {
      parts.push({ kind: 'link', href, children: parseInline(label) });
    } else if (code !== undefined) parts.push({ kind: 'code', text: code });
    else if (bold !== undefined) parts.push({ kind: 'bold', children: parseInline(bold) });
    else parts.push({ kind: 'italic', children: parseInline(star ?? underscore ?? '') });
    end = match.index + whole.length;
  }
  if (end < text.length) parts.push({ kind: 'text', text: text.slice(end) });
  return parts;
}
