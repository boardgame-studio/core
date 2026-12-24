import type { GameManifest, RendererEntry, WrittenManifest } from './manifest.js';

/**
 * The files of a game, wherever they are: on a disk, or uploaded. Every path is inside the game
 * folder and has `/`, such as `core/src/rules/index.ts`.
 */
export interface GameFolder {
  /** What is at a path, or `null` for nothing. */
  readonly kindOf: (path: string) => 'file' | 'folder' | null;
  /** The names in a folder. Empty when there is no such folder. */
  readonly list: (path: string) => readonly string[];
  readonly read: (path: string) => Uint8Array;
  readonly readText: (path: string) => string;
}

export type CompletedManifest =
  | {
      readonly ok: true;
      readonly manifest: GameManifest;
      /** What is no mistake, but easy to miss. */
      readonly notes: readonly string[];
    }
  /** One line for each problem, with the file and what to do. */
  | { readonly ok: false; readonly message: string };

const CORE = 'core/src';
const CLIENTS = 'client';
const ASSETS = 'client/assets';
const GUIDES = 'docs/guides';

/** The clients that have a name and a kind by their folder. The first one that is there is the default. */
const KNOWN_CLIENTS: Readonly<Record<string, Pick<RendererEntry, 'name' | 'kind'>>> = {
  dom: { name: 'HTML', kind: 'browser' },
  pixi: { name: 'Pixi', kind: 'browser' },
  three: { name: '3D', kind: 'browser' },
  terminal: { name: 'Terminal', kind: 'terminal' },
};
/** Folders in `client` that are no clients. */
const NO_CLIENTS: ReadonlySet<string> = new Set(['shared', 'assets', 'node_modules']);

/** In bytes. */
const LARGEST_IMAGE = 2 * 1024 * 1024;

const entryOf = (folder: string) => `${folder}/index.ts`;
const isHidden = (name: string) => name.startsWith('.');

/**
 * Completes `game.json` with what is in the standard places of the folder, and checks that every
 * part is there. From version 4 a part that `game.json` leaves out is in its standard place; before
 * that, the game does not have it. The build, the Studio and a host use it, so a folder is refused
 * for the same reasons everywhere (docs/decisions/projects.md).
 */
export function completeManifest(written: WrittenManifest, folder: GameFolder): CompletedManifest {
  const problems: string[] = [];
  const notes: string[] = [];
  const isStandard = written.manifestVersion === 4;
  const isFile = (path: string) => folder.kindOf(path) === 'file';

  const findModule = (name: 'rules' | 'bots' | 'metrics' | 'tutorial'): string | undefined => {
    const place = `${CORE}/${name}`;
    const path = written[name];
    if (path !== undefined) {
      if (!isFile(path)) {
        problems.push(`"${name}" is "${path}", but there is no such file.`);
      } else if (isStandard && path !== entryOf(place) && isFile(entryOf(place))) {
        problems.push(
          `"${name}" is "${path}", but the game also has ${entryOf(place)}. Remove one of them.`,
        );
      }
      return path;
    }
    if (!isStandard) return undefined;
    if (isFile(entryOf(place))) return entryOf(place);
    if (folder.kindOf(place) !== null) {
      problems.push(
        `${place} has no index.ts. Add it, or write the path of the file as "${name}" in game.json.`,
      );
    } else if (name === 'rules') {
      problems.push(
        `The game has no rules. Write them in ${entryOf(place)}, or write the path of the file as "rules" in game.json.`,
      );
    }
    return undefined;
  };

  const findAssetFolder = (): string | undefined => {
    const path = written.assets;
    if (path === undefined) {
      return isStandard && folder.kindOf(ASSETS) === 'folder' ? ASSETS : undefined;
    }
    if (folder.kindOf(path) !== 'folder') {
      problems.push(`"assets" is "${path}", but there is no such folder.`);
    } else if (
      isStandard &&
      path.replace(/\/+$/, '') !== ASSETS &&
      folder.kindOf(ASSETS) === 'folder'
    ) {
      problems.push(`"assets" is "${path}", but the game also has ${ASSETS}. Remove one of them.`);
    }
    return path;
  };

  const findClients = (): RendererEntry[] => {
    const folders = isStandard
      ? folder
          .list(CLIENTS)
          .filter((name) => !NO_CLIENTS.has(name) && !isHidden(name))
          .filter((name) => folder.kindOf(`${CLIENTS}/${name}`) === 'folder')
      : [];
    if (written.clients !== undefined) {
      for (const { name, module } of written.clients) {
        if (module !== undefined && !isFile(module)) {
          problems.push(`The renderer "${name}" is in "${module}", but there is no such file.`);
        }
      }
      for (const name of folders) {
        const place = `${CLIENTS}/${name}/`;
        if (!written.clients.some(({ module }) => module?.startsWith(place))) {
          notes.push(`"clients" in game.json leaves out ${CLIENTS}/${name}, so it is not built.`);
        }
      }
      return written.clients;
    }
    const known = Object.keys(KNOWN_CLIENTS);
    const rank = (name: string) => (known.includes(name) ? known.indexOf(name) : known.length);
    return folders
      .sort((a, b) => rank(a) - rank(b) || compare(a, b))
      .flatMap((name) => {
        const module = entryOf(`${CLIENTS}/${name}/src`);
        if (!isFile(module)) {
          problems.push(
            `${CLIENTS}/${name} has no src/index.ts, so it is no client. Add it, or list the clients of the game as "clients" in game.json. Code that clients share belongs in ${CLIENTS}/shared.`,
          );
          return [];
        }
        return [{ ...(KNOWN_CLIENTS[name] ?? { name: toName(name), kind: 'browser' }), module }];
      });
  };

  const findImage = (name: 'cover' | 'background', assets: string | undefined) => {
    let path = written[name];
    const place = assets?.replace(/\/+$/, '');
    if (path === undefined) {
      if (!isStandard || place === undefined) return undefined;
      const [first, second] = folder
        .list(place)
        .filter((file) => file.replace(/\.[^.]*$/, '') === name)
        .sort(compare);
      if (first === undefined) return undefined;
      path = `${place}/${first}`;
      // A folder with this name is only a folder with assets.
      if (!isFile(path)) return undefined;
      if (second !== undefined) {
        problems.push(`${place} has both ${first} and ${second}. Keep one of them.`);
        return undefined;
      }
    } else if (!isFile(path)) {
      problems.push(`"${name}" is "${path}", but there is no such file.`);
      return undefined;
    } else if (place === undefined || !path.startsWith(`${place}/`)) {
      problems.push(`"${name}" is "${path}". Move it into the folder with the assets of the game.`);
      return undefined;
    }
    const bytes = folder.read(path);
    if (!isPicture(bytes)) problems.push(`${path} must be a PNG, JPEG or WebP image.`);
    if (bytes.byteLength > LARGEST_IMAGE) problems.push(`${path} is larger than 2 MB.`);
    return path;
  };

  const findGuides = (): GameManifest['guides'] => {
    if (written.guides !== undefined) {
      for (const { file } of written.guides) {
        if (!isFile(file)) problems.push(`The guide "${file}" does not exist.`);
      }
      return written.guides;
    }
    if (!isStandard) return [];
    const rank = (name: string) => (name === 'rules.md' ? 0 : 1);
    return folder
      .list(GUIDES)
      .filter((name) => name.endsWith('.md') && !isHidden(name) && isFile(`${GUIDES}/${name}`))
      .sort((a, b) => rank(a) - rank(b) || compare(a, b))
      .flatMap((name) => {
        const file = `${GUIDES}/${name}`;
        const title = findHeading(folder.readText(file));
        if (title !== null) return [{ title, file }];
        problems.push(
          `${file} has no heading, which is the title of the guide. Start it with a line such as "# Rules".`,
        );
        return [];
      });
  };

  const rules = findModule('rules');
  const bots = findModule('bots');
  const metrics = findModule('metrics');
  const tutorial = findModule('tutorial');
  const assets = findAssetFolder();
  const clients = findClients();
  const cover = findImage('cover', assets);
  const background = findImage('background', assets);
  const guides = findGuides();
  const { defaultClient, ...rest } = written;
  if (defaultClient !== undefined && !clients.some(({ name }) => name === defaultClient)) {
    const names = clients.map(({ name }) => `"${name}"`).join(', ');
    problems.push(
      `"defaultClient" is "${defaultClient}", but the game has no such client.${names === '' ? '' : ` Choose from: ${names}.`}`,
    );
  }
  if (rules === undefined || problems.length > 0) {
    return { ok: false, message: problems.map((problem) => `  ${problem}`).join('\n') };
  }
  return {
    ok: true,
    notes,
    manifest: {
      ...rest,
      rules,
      ...(bots === undefined ? {} : { bots }),
      ...(metrics === undefined ? {} : { metrics }),
      ...(tutorial === undefined ? {} : { tutorial }),
      ...(assets === undefined ? {} : { assets }),
      ...(cover === undefined ? {} : { cover }),
      ...(background === undefined ? {} : { background }),
      // Every reader takes the first one as the default.
      clients: [
        ...clients.filter(({ name }) => name === defaultClient),
        ...clients.filter(({ name }) => name !== defaultClient),
      ],
      guides,
    },
  };
}

/** Whether a new or deleted file at this path can change what `completeManifest` finds. */
export function isStandardPlace(path: string): boolean {
  return (
    /^core\/src\/(?:rules|bots|metrics|tutorial)\/[^/]+$/.test(path) ||
    /^client\/[^/]+\/src\/index\.ts$/.test(path) ||
    path.startsWith(`${ASSETS}/`) ||
    path.startsWith(`${GUIDES}/`)
  );
}

/**
 * The standard folders that the game does not use yet. A new file in one of them belongs to the
 * game, so a build from before is out of date.
 */
export function listUnusedPlaces(manifest: GameManifest): string[] {
  if (manifest.manifestVersion !== 4) return [];
  const used = [
    manifest.rules,
    manifest.bots,
    manifest.metrics,
    manifest.tutorial,
    ...manifest.clients.map(({ module }) => module),
  ];
  const isUnused = (place: string) => !used.some((file) => file?.startsWith(`${place}/`));
  return [
    ...['bots', 'metrics', 'tutorial'].map((name) => `${CORE}/${name}`),
    ...Object.keys(KNOWN_CLIENTS).map((name) => `${CLIENTS}/${name}/src`),
  ]
    .filter(isUnused)
    .concat(manifest.assets === undefined ? [ASSETS] : [], GUIDES);
}

/** The first heading of a Markdown text, without its marks, or `null`. */
function findHeading(text: string): string | null {
  let isCode = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) isCode = !isCode;
    const heading = isCode ? null : /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line)?.[1];
    const title = heading?.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '');
    if (title?.trim()) return title.trim();
  }
  return null;
}

/** The first bytes say what an image is. A host shows these kinds, which cannot hold a script. */
function isPicture(bytes: Uint8Array): boolean {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  return (
    text(0, 8) === '\x89PNG\r\n\x1a\n' ||
    text(0, 3) === '\xff\xd8\xff' ||
    (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP')
  );
}

/** The name of a client from its folder: `big-table` is `Big table`. */
function toName(folder: string): string {
  const words = folder.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The same order on every computer. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
