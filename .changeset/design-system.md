---
'@boardgame-studio/studio-pages': minor
---

The theme and the parts of `studio-pages/ui` are now the design system, in the repository of the Studio. It is not on npm: a program that uses `studio-pages` installs `@boardgame-studio/design-system` from its GitHub release, and imports the parts, `theme.css` and `tailwind.css` from there.
