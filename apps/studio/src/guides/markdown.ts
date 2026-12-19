/**
 * Reads the Markdown of a guide into blocks. It knows the parts that rules need: headings,
 * paragraphs, lists, tables, images, bold, italic, and code. It never passes HTML through, so a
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

export type Block =
  | { readonly kind: 'heading'; readonly level: 1 | 2 | 3 | 4; readonly content: readonly Inline[] }
  | { readonly kind: 'paragraph'; readonly content: readonly Inline[] }
  | {
      readonly kind: 'list';
      readonly ordered: boolean;
      readonly items: readonly (readonly Inline[])[];
    }
  | {
      readonly kind: 'table';
      readonly head: readonly (readonly Inline[])[];
      readonly rows: readonly (readonly (readonly Inline[])[])[];
    }
  | { readonly kind: 'rule' };

const LIST_ITEM = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/;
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
      const ordered = item[1] !== undefined;
      const items: (readonly Inline[])[] = [];
      let current: string | null = null;
      while (index < lines.length) {
        const next = lines[index] ?? '';
        const match = LIST_ITEM.exec(next);
        if (match) {
          if (current !== null) items.push(parseInline(current));
          current = match[2] ?? '';
        } else if (next.trim() !== '' && /^\s+/.test(next) && current !== null) {
          current += ` ${next.trim()}`;
        } else break;
        index++;
      }
      if (current !== null) items.push(parseInline(current));
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length) {
      const next = lines[index] ?? '';
      if (next.trim() === '' || /^#{1,4}\s/.test(next) || LIST_ITEM.test(next)) break;
      if (next.trim().startsWith('|') && TABLE_RULE.test(lines[index + 1] ?? '')) break;
      paragraph.push(next.trim());
      index++;
    }
    blocks.push({ kind: 'paragraph', content: parseInline(paragraph.join(' ')) });
  }
  return blocks;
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
  /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/;

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  let rest = text;
  while (rest !== '') {
    const match = INLINE.exec(rest);
    if (!match) {
      parts.push({ kind: 'text', text: rest });
      break;
    }
    if (match.index > 0) parts.push({ kind: 'text', text: rest.slice(0, match.index) });
    const [whole, alt, asset, label, href, code, bold, star, underscore] = match;
    if (asset !== undefined) parts.push({ kind: 'image', alt: alt ?? '', asset });
    else if (label !== undefined && href !== undefined) {
      parts.push({ kind: 'link', href, children: parseInline(label) });
    } else if (code !== undefined) parts.push({ kind: 'code', text: code });
    else if (bold !== undefined) parts.push({ kind: 'bold', children: parseInline(bold) });
    else parts.push({ kind: 'italic', children: parseInline(star ?? underscore ?? '') });
    rest = rest.slice(match.index + whole.length);
  }
  return parts;
}
