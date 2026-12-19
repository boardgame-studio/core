import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');

/** Uses the source of our packages, so that an old build cannot hide a problem. */
export const sourceAlias = [
  {
    find: /^@boardgame-studio\/example-([a-z-]+)\/(rules|presentation|agents)$/,
    replacement: path.join(root, 'packages/game-examples/$1/src/$2/index.ts'),
  },
  {
    find: /^@boardgame-studio\/([a-z-]+)\/(rules|presentation)$/,
    replacement: path.join(root, 'packages/plugins/$1/src/$2/index.ts'),
  },
  {
    find: /^@boardgame-studio\/([a-z-]+)$/,
    replacement: path.join(root, 'packages/$1/src/index.ts'),
  },
];
