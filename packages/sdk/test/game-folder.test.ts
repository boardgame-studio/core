import { describe, expect, it } from 'vitest';
import {
  completeManifest,
  isStandardPlace,
  listUnusedPlaces,
  parseManifest,
  type GameFolder,
} from '../src/index.js';

const PNG = '\x89PNG\r\n\x1a\n';
const basic = { 'core/src/rules/index.ts': '', 'client/dom/src/index.ts': '' };

/** A folder with these files. A path with `/` at its end is an empty folder. */
function folderOf(files: Readonly<Record<string, string>>): GameFolder {
  const names = Object.keys(files);
  const readText = (path: string) => files[path] ?? '';
  return {
    kindOf: (path) =>
      names.includes(path)
        ? 'file'
        : names.some((name) => name.startsWith(`${path.replace(/\/$/, '')}/`))
          ? 'folder'
          : null,
    list: (path) => [
      ...new Set(
        names
          .filter((name) => name.startsWith(`${path}/`))
          .map((name) => name.slice(path.length + 1).split('/')[0] ?? ''),
      ),
    ],
    read: (path) => Uint8Array.from(readText(path), (letter) => letter.charCodeAt(0)),
    readText,
  };
}

function complete(files: Readonly<Record<string, string>>, changes: object = {}) {
  const parsed = parseManifest({
    manifestVersion: 4,
    id: 'pig',
    name: 'Pig',
    description: 'A dice game.',
    platform: '^0.1.0',
    ...changes,
  });
  if (!parsed.ok) throw new Error(parsed.message);
  return completeManifest(parsed.manifest, folderOf(files));
}
const manifestOf = (...args: Parameters<typeof complete>) => {
  const result = complete(...args);
  if (!result.ok) throw new Error(result.message);
  return result.manifest;
};
const problemOf = (...args: Parameters<typeof complete>) => {
  const result = complete(...args);
  return result.ok ? '' : result.message;
};

describe('a game folder', () => {
  it('needs nothing in game.json for the parts in their standard places', () => {
    const files = {
      ...basic,
      'core/src/bots/index.ts': '',
      'core/src/metrics/index.ts': '',
      'client/terminal/src/index.ts': '',
      'client/three/src/index.ts': '',
      'client/big-table/src/index.ts': '',
      'client/pixi/src/index.ts': '',
      'client/shared/src/art.ts': '',
      'client/README.md': '',
      'client/assets/board.svg': '',
      'client/assets/cover.png': PNG,
      'client/assets/background.webp': 'RIFF0000WEBP',
      'docs/guides/aid.md': '```\n# not this\n```\n## The *aid* for [you](x) ##\n',
      'docs/guides/rules.md': '# Rules of Pig\r\n\r\n# More\r\n',
      'docs/notes.md': '# Secret plans\n',
    };
    expect(manifestOf(files)).toEqual({
      manifestVersion: 4,
      id: 'pig',
      name: 'Pig',
      description: 'A dice game.',
      platform: '^0.1.0',
      rules: 'core/src/rules/index.ts',
      bots: 'core/src/bots/index.ts',
      metrics: 'core/src/metrics/index.ts',
      assets: 'client/assets',
      cover: 'client/assets/cover.png',
      background: 'client/assets/background.webp',
      clients: [
        { name: 'HTML', kind: 'browser', module: 'client/dom/src/index.ts' },
        { name: 'Pixi', kind: 'browser', module: 'client/pixi/src/index.ts' },
        { name: '3D', kind: 'browser', module: 'client/three/src/index.ts' },
        { name: 'Terminal', kind: 'terminal', module: 'client/terminal/src/index.ts' },
        { name: 'Big table', kind: 'browser', module: 'client/big-table/src/index.ts' },
      ],
      guides: [
        { title: 'Rules of Pig', file: 'docs/guides/rules.md' },
        { title: 'The aid for you', file: 'docs/guides/aid.md' },
      ],
      plugins: [],
      capabilities: [],
      tags: [],
    });
  });

  it('may have only rules', () => {
    const manifest = manifestOf({ 'core/src/rules/index.ts': '' });
    expect(manifest).toMatchObject({ clients: [], guides: [] });
    expect(Object.keys(manifest)).not.toContain('bots');
  });

  it('may have its parts elsewhere', () => {
    const files = { 'src/rules.ts': '', 'src/ai.ts': '', 'images/box.jpg': '\xff\xd8\xff' };
    const paths = { rules: 'src/rules.ts', bots: 'src/ai.ts', assets: 'images' };
    expect(manifestOf(files, { ...paths, cover: 'images/box.jpg' })).toMatchObject({
      ...paths,
      cover: 'images/box.jpg',
    });
  });

  it('puts the default client first', () => {
    const files = { ...basic, 'client/pixi/src/index.ts': '' };
    const names = manifestOf(files, { defaultClient: 'Pixi' }).clients.map(({ name }) => name);
    expect(names).toEqual(['Pixi', 'HTML']);
    expect(problemOf(files, { defaultClient: '3D' })).toContain(
      '"defaultClient" is "3D", but the game has no such client. Choose from: "HTML", "Pixi".',
    );
  });

  it('builds only the clients that game.json lists, and mentions the others', () => {
    const files = { ...basic, 'client/pixi/src/table.ts': '' };
    const clients = [{ name: 'Board', kind: 'browser', module: 'client/dom/src/index.ts' }];
    const result = complete(files, { clients });
    expect(result).toMatchObject({ ok: true, manifest: { clients } });
    expect(result.ok && result.notes).toEqual([
      '"clients" in game.json leaves out client/pixi, so it is not built.',
    ]);
  });

  it.each<[string, Record<string, string>, object, string]>([
    ['no rules', { 'game.json': '' }, {}, 'The game has no rules. Write them in core/src/rules'],
    [
      'a folder without its module',
      { ...basic, 'core/src/bots/greedy.ts': '' },
      {},
      'core/src/bots has no index.ts',
    ],
    ['an empty folder', { ...basic, 'core/src/bots/': '' }, {}, 'core/src/bots has no index.ts'],
    [
      'a client without its module',
      { ...basic, 'client/pixi/index.ts': '' },
      {},
      'client/pixi has no src/index.ts',
    ],
    [
      'a wrong path',
      basic,
      { bots: 'src/ai.ts' },
      '"bots" is "src/ai.ts", but there is no such file.',
    ],
    [
      'two places for one part',
      { ...basic, 'core/src/bots/index.ts': '', 'src/ai.ts': '' },
      { bots: 'src/ai.ts' },
      'but the game also has core/src/bots/index.ts',
    ],
    [
      'two asset folders',
      { ...basic, 'client/assets/a.svg': '', 'images/b.svg': '' },
      { assets: 'images' },
      'but the game also has client/assets',
    ],
    [
      'a cover that is no picture',
      { ...basic, 'client/assets/cover.svg': '<svg/>' },
      {},
      'client/assets/cover.svg must be a PNG, JPEG or WebP image.',
    ],
    [
      'two covers',
      { ...basic, 'client/assets/cover.jpg': '', 'client/assets/cover.png': '' },
      {},
      'has both cover.jpg and cover.png',
    ],
    [
      'a large cover',
      { ...basic, 'client/assets/cover.png': PNG + ' '.repeat(2 ** 21) },
      {},
      'cover.png is larger than 2 MB',
    ],
    [
      'a cover outside the assets',
      { ...basic, 'box.png': PNG },
      { cover: 'box.png' },
      'Move it into the folder with the assets',
    ],
    [
      'a guide without a title',
      { ...basic, 'docs/guides/rules.md': 'Roll the die.' },
      {},
      'docs/guides/rules.md has no heading',
    ],
  ])('explains %s', (_what, files, changes, message) => {
    expect(problemOf(files, changes)).toContain(message);
  });

  it('names every problem at once', () => {
    const lines = problemOf({ 'client/pixi/a.ts': '', 'docs/guides/a.md': '' }).split('\n');
    expect(lines).toHaveLength(3);
  });

  it('takes nothing for granted before version 4', () => {
    const files = { ...basic, 'core/src/bots/index.ts': '', 'docs/guides/rules.md': '' };
    const old = { manifestVersion: 3, rules: 'core/src/rules/index.ts' };
    const result = complete(files, old);
    expect(result).toMatchObject({ ok: true, notes: [], manifest: { clients: [], guides: [] } });
    expect(result.ok && 'bots' in result.manifest).toBe(false);
  });

  it('knows which new files matter', () => {
    for (const file of ['core/src/bots/index.ts', 'client/x/src/index.ts', 'docs/guides/a.md']) {
      expect(isStandardPlace(file)).toBe(true);
    }
    expect(isStandardPlace('client/dom/src/board.ts')).toBe(false);
    expect(isStandardPlace('docs/notes.md')).toBe(false);
    expect(listUnusedPlaces(manifestOf(basic))).toEqual([
      'core/src/bots',
      'core/src/metrics',
      'core/src/tutorial',
      'client/pixi/src',
      'client/three/src',
      'client/terminal/src',
      'client/assets',
      'docs/guides',
    ]);
    const old = manifestOf(basic, { manifestVersion: 3, rules: 'core/src/rules/index.ts' });
    expect(listUnusedPlaces(old)).toEqual([]);
  });
});
