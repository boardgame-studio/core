# @boardgame-studio/studio-pages

The page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both.

All colors are in `src/theme.css`, and each one has a purpose, such as playing or simulations. A page with Tailwind imports `tailwind.css` for them, and takes its buttons, dialogs and fields from `studio-pages/ui/*`.

It is a part of Boardgame Studio for its own programs. A game does not need it. See [the documentation](https://github.com/boardgame-studio/core/blob/main/docs/PACKAGES.md).
