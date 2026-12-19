# 7. A plugin is a library of game elements that a game lists

- Status: Accepted
- Date: 2026-12-17

## Context

Several games need the same elements. Hearts and Tablić use the same deck of cards, with the same faces, names, and image for the back. Other games will share dice, dominoes, or hexes.

These elements do not belong in the platform, because most games do not need them. But a normal npm package is not enough either: the platform must also find its images, and a renderer must know whether it can draw its elements.

## Decision

### A plugin is a library of game elements

A plugin brings reusable elements into the game itself: their logic, their look, and their assets. It does not extend the Studio or other tools for developers.

It is an npm package with a `plugin.json` next to its `package.json`. It does not have to be published. It can come from npm, from a folder on the computer, or from the same repository as the game, because package managers already support all three.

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
"plugins": ["@boardgame-studio/plugin-playing-cards"]
```

The package is also a dependency in the `package.json` of the game. The Studio has no plugins of its own. Everybody who opens a game therefore gets the same plugins, and a replay needs no knowledge about the computer that made it.

### What a plugin can add

| Addition                                    | How a game uses it                                                      | Task    |
| ------------------------------------------- | ----------------------------------------------------------------------- | ------- |
| Logic of elements, such as a deck           | A normal import, such as `@boardgame-studio/plugin-playing-cards/core`  | MAL-153 |
| A look made of the elements of the platform | A normal import, such as `@boardgame-studio/plugin-playing-cards/scene` | MAL-153 |
| Images and other assets                     | An asset ID with the ID of the plugin: `playing-cards:card-back`        | MAL-153 |
| New kinds of elements                       | A node kind with the ID of the plugin, such as `hex-tiles:tile`         | MAL-157 |

A plugin with rules and pictures has separate entries for them. Rules must not depend on pictures, in a plugin as in a game. [ADR 9](0009-repository-layout.md) names these entries levels: `/core`, and one level for each technology of pictures.

### A renderer knows which plugins it can draw

A renderer is not a plugin. The game chooses it, or gets the default renderer (MAL-158). The default renderer draws only the elements of the platform. Another renderer lists:

- the plugins whose elements it **supports**
- the plugins that it **requires**, because it does not work without them

The CLI compares these lists with the plugins of the game before it starts. It refuses a plugin with elements that the renderer does not support, and a game without a plugin that the renderer requires. The message names the plugin and the renderer.

A plugin without its own elements, such as `playing-cards`, works with every renderer.

### Trust

A plugin runs with the permissions of the developer, like the game itself ([ADR 5](0005-game-projects.md)). There is no sandbox.

## Consequences

- The platform uses its own plugins, so we notice when the system is awkward.
- `sdk` stays small. It contains what every kind of game can need, and plugins contain the rest.
- A new version of a plugin can change the rules of a game. A saved match must therefore contain the versions of the plugins (MAL-154).
- The game page must contain one copy of the SDK, also when a plugin brings its own.

## Alternatives considered

- **Everything in the SDK.** Playing cards would be followed by dominoes, dice, and hexes, and each game would carry all of them.
- **Plugins that the Studio installs for all games.** The same game would then behave differently on two computers.
- **Plugins that extend the Studio, such as with their own tabs.** They would be tools for developers, and not parts of a game.
- **A replacement picture for unknown elements.** Every renderer could show every game. But each element would need a second picture that nobody looks at, and a game would look wrong without an explanation.
- **Plugins that register themselves in code.** The platform would have to run a plugin to learn what it adds.
