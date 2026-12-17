# Plugins

A plugin is an npm package with parts that several games can use. It can contain code for rules, pictures, and tests, and it can contain images. [ADR 7](ADR/0007-plugins.md) explains the decisions and what comes next: computer players, panels in the Studio, new elements, and other renderers.

## Use a plugin

1. Install the package in the folder of the game:

   ```sh
   pnpm add @boardgame-studio/playing-cards # from npm
   pnpm add ../my-cards                     # from a folder on your computer
   ```

2. List it in `game.json`:

   ```json
   "plugins": ["@boardgame-studio/playing-cards"]
   ```

3. Import its code, and use its assets by their ID:

   ```js
   import { getCardFace } from '@boardgame-studio/playing-cards/presentation';

   const back = { asset: 'playing-cards:card-back' };
   ```

`bgs dev` checks the plugins and says what is wrong, for example when one is not installed. Only the game lists plugins. The Studio has none of its own, so everybody who opens the game gets the same ones.

A plugin runs with your permissions, like every npm package. Install only plugins that you trust.

## Write a plugin

A plugin does not have to be published. A folder is enough:

```text
my-cards/
├── plugin.json
├── package.json
├── src/
│   ├── rules/index.ts
│   └── presentation/index.ts
└── assets/
    └── back.svg
```

`plugin.json` says what the plugin adds:

```json
{
  "manifestVersion": 1,
  "id": "my-cards",
  "name": "My cards",
  "description": "Cards for my games.",
  "platform": "^0.0.0",
  "assets": "assets"
}
```

| Field      | Meaning                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `id`       | Lowercase words with hyphens. Two plugins of one game cannot have the same ID                          |
| `platform` | The versions of the platform that the plugin supports                                                  |
| `assets`   | The folder with images. `assets/back.svg` has the ID `my-cards:back`. Leave it out when there are none |

`package.json` has one entry for rules and one for pictures, so that rules never load a picture. `@boardgame-studio/game-sdk` is a peer dependency, because the game already has it:

```json
{
  "name": "my-cards",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./package.json": "./package.json",
    "./plugin.json": "./plugin.json",
    "./rules": "./src/rules/index.ts",
    "./presentation": "./src/presentation/index.ts"
  },
  "peerDependencies": {
    "@boardgame-studio/game-sdk": "^0.0.0"
  }
}
```

While the plugin is a folder on your computer, the Studio loads the game again after each change of its code, its assets, and `plugin.json`. Before you publish a plugin, compile it to JavaScript, because Node.js does not run TypeScript from `node_modules`.

The code of a plugin follows the same rules as the code of a game. The part for rules must be [deterministic](ADR/0002-determinism.md), and the part for pictures returns only data.
