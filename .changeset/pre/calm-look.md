---
'@boardgame-studio/studio-pages': minor
'@boardgame-studio/studio-cli': minor
---

One calm look for the match tools, the Studio and the website. Near a game, only the game has color: a page has one filled button, and everything else is grey with the color of its purpose on the icon.

- `studio-pages/theme.css` has all colors and fonts, and `studio-pages/tailwind.css` gives them to a page with Tailwind. A page that uses `tools.css` needs one of the two as well.
- `studio-pages/ui/*` has the button, badge, card, dialog, field, menu, state, toaster and the card for something that runs.
- `ProjectMenu` is the menu of a game at the side. It folds to icons, makes room for a match by itself, and becomes a drawer on a phone.
- A host can give a `bar`, which is above the pages of a game when no match is on the screen. `TopBar` takes `links`.
