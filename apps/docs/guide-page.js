import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { GUIDE_PAGES } from './guides.js';
import { REPOSITORY } from './names.js';

/** The title of a guide: its first line, which is a heading. */
function titleOf(text, file) {
  const title = /^# (.+)\n/.exec(text)?.[1];
  if (title === undefined) throw new Error(`docs/${file} does not begin with a title.`);
  return title;
}

/** Turns a guide into a page: its title goes above the page, and its links lead to other pages. */
export function toPage(text, file, root) {
  const title = titleOf(text, file);
  const body = text.slice(text.indexOf('\n') + 1).trimStart();
  const firstParagraph = /^(?![#`|>-])[^\n]+/.exec(body)?.[0] ?? title;
  const description = plain(firstParagraph).split(/(?<=\.) /)[0];
  return [
    '---',
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    `editUrl: ${REPOSITORY}/edit/main/docs/${file}`,
    '---',
    '',
    outsideOfCode(body, (part) => replaceLinks(part, file, root)),
  ].join('\n');
}

const plain = (text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*]/g, '');

/** Changes the text, but no block of code. A longer fence can contain shorter ones. */
function outsideOfCode(text, change) {
  let fence = null;
  return text
    .split('\n')
    .map((line) => {
      const mark = /^\s*(`{3,})/.exec(line)?.[1];
      if (fence !== null) {
        if (mark !== undefined && mark.length >= fence.length) fence = null;
        return line;
      }
      if (mark !== undefined) {
        fence = mark;
        return line;
      }
      return change(line);
    })
    .join('\n');
}

function replaceLinks(line, file, root) {
  // Code inside a line stays as it is, unless it is the text of a link.
  return line.replace(
    /`[^`]*`(?!\])|\[([^\]]+)\]\((?!https?:|#)([^)#\s]+)(#[^)\s]+)?\)/g,
    (found, label, target, anchor = '') => {
      if (target === undefined) return found;
      const full = path.resolve(root, 'docs', target);
      if (!existsSync(full))
        throw new Error(`docs/${file} links to ${target}, which is not there.`);
      const inDocs = path.relative(path.join(root, 'docs'), full);
      // A reader of the website does not know the names of the files.
      const text = label === target ? titleOf(readFileSync(full, 'utf8'), inDocs) : label;
      const page = GUIDE_PAGES.find((guide) => guide.file === inDocs);
      if (page === undefined) {
        const inRepository = path.relative(root, full).split(path.sep).join('/');
        const name =
          label === target && inDocs.startsWith('decisions') ? `Decision: ${text}` : text;
        return `[${name}](${REPOSITORY}/blob/main/${inRepository}${anchor})`;
      }
      return `[${text}](/guides/${page.slug}/${anchor})`;
    },
  );
}
