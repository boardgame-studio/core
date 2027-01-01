# @boardgame-studio/studio-pages

The page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both.

Its colors and small parts come from the [design system](https://github.com/boardgame-studio/studio/tree/main/packages/design-system), which the repository of the Studio has. A page that uses this package installs that one too.

It is a part of Boardgame Studio for its own programs, and not on npm: a game does not need it. Each release of the core puts its built file on GitHub, with the same version:

```json
"@boardgame-studio/studio-pages": "https://github.com/boardgame-studio/core/releases/download/studio-pages-v<version>/studio-pages.tgz"
```

The program needs the other packages of the core in that version too. See [the documentation](https://github.com/boardgame-studio/core/blob/main/docs/PACKAGES.md).
