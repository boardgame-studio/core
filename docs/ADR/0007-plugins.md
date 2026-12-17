# 7. A plugin is an npm package that a game lists

- Status: Accepted
- Date: 2026-12-17

## Context

Developers should be able to extend the platform, and not only build games on it. The development plan had plugins at the very end, after real use cases appear. The first case is here: Hearts and Tablić use the same deck of cards, with the same faces, names, and image for the back.

The other cases follow from what the platform is for: computer players, panels in the Studio, new elements on the board, and other renderers.

## Decision

### A plugin is an npm package

A plugin is an npm package with a `plugin.json` next to its `package.json`. It does not have to be published. It can come from npm, from a folder on the computer, or from the same repository as the game, because package managers already support all three.

```json
{
  "manifestVersion": 1,
  "id": "playing-cards",
  "name": "Playing cards",
  "description": "A deck of 52 cards, with faces and names.",
  "platform": "^0.0.0",
  "assets": "assets"
}
```

`plugin.json` says what the plugin adds, so a tool can read it without running code. Each new kind of addition gets its own field when we build it.

### Only a game lists plugins

```json
"plugins": ["@boardgame-studio/playing-cards"]
```

The package is also a dependency in the `package.json` of the game. The Studio has no plugins of its own. Everybody who opens a game therefore gets the same plugins, and a replay needs no knowledge about the computer that made it.

### What a plugin can add

| Addition                        | How a game uses it                                                      | Task    |
| ------------------------------- | ----------------------------------------------------------------------- | ------- |
| Code for rules, pictures, tests | A normal import, such as `@boardgame-studio/playing-cards/rules`        | MAL-153 |
| Images and other assets         | An asset ID with the ID of the plugin: `playing-cards:card-back`        | MAL-153 |
| Computer players                | They appear next to the players of the game                             | MAL-155 |
| Panels in the Studio            | Each one is a tab with its own frame, as in [ADR 6](0006-game-frame.md) | MAL-156 |
| Elements for the presentation   | A node kind with the ID of the plugin, such as `hex-tiles:tile`         | MAL-157 |
| A renderer                      | The game chooses it. Otherwise, it gets the default renderer            | MAL-158 |

A plugin with rules and pictures has separate entries for them. Rules must not depend on pictures, in a plugin as in a game.

### A renderer knows which plugins it can draw

The default renderer draws only the elements of the platform. Another renderer lists in its `plugin.json`:

- the plugins whose elements it **supports**
- the plugins that it **requires**, because it does not work without them

The CLI compares these lists with the plugins of the game before it starts. It refuses a plugin with elements that the renderer does not support, and a game without a plugin that the renderer requires. The message names the plugin and the renderer.

A plugin without its own elements, such as `playing-cards`, works with every renderer.

### Trust

A plugin runs with the permissions of the developer, like the game itself ([ADR 5](0005-game-projects.md)). There is no sandbox.

## Consequences

- The platform uses its own plugins, so we notice when the system is awkward.
- `game-sdk` stays small. It contains what every kind of game can need, and plugins contain the rest.
- A developer who wants the same panel in every game must list the plugin in every game.
- A new version of a plugin can change the rules of a game. A saved match must therefore contain the versions of the plugins (MAL-154).
- The game page must contain one copy of the SDK, also when a plugin brings its own.

## Alternatives considered

- **Everything in the SDK.** Playing cards would be followed by dominoes, dice, and hexes, and each game would carry all of them.
- **Plugins of the Studio, for all games.** This is practical for personal tools, but the same game would then behave differently on two computers.
- **A replacement picture for unknown elements.** Every renderer could show every game. But each element would need a second picture that nobody looks at, and a game would look wrong without an explanation.
- **Plugins that register themselves in code.** The platform would have to run a plugin to learn what it adds.
