# @boardgame-studio/studio-pages

## 0.1.0-next.59

### Patch Changes

- [#294](https://github.com/boardgame-studio/core/pull/294) [`dfce277`](https://github.com/boardgame-studio/core/commit/dfce27701a58bac35d73a25d5b8328f59bdd9251) Thanks [@maleksandar](https://github.com/maleksandar)! - A replay goes to another place at once: it does not wait for the animations of what it has left. While you drag the slider, only the newest place counts. The search in the log and the timeline finds fields, such as `company: "longshot"` or `price: >20`, and suggests the fields, types and values of the match.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.59
  - @boardgame-studio/runtime-batch@0.1.0-next.59
  - @boardgame-studio/sdk@0.1.0-next.59
  - @boardgame-studio/studio-protocol@0.1.0-next.59

## 0.1.0-next.58

### Patch Changes

- [#292](https://github.com/boardgame-studio/core/pull/292) [`85a6671`](https://github.com/boardgame-studio/core/commit/85a667136590f18c2b262ee53e774e249bfdf311) Thanks [@maleksandar](https://github.com/maleksandar)! - A replay of a playtest or a saved match uses the build of its version when the rules have changed since then.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.58
  - @boardgame-studio/runtime-batch@0.1.0-next.58
  - @boardgame-studio/sdk@0.1.0-next.58
  - @boardgame-studio/studio-protocol@0.1.0-next.58

## 0.1.0-next.57

### Patch Changes

- [#284](https://github.com/boardgame-studio/core/pull/284) [`1d9078b`](https://github.com/boardgame-studio/core/commit/1d9078b1c865bf9445cca04c2a92ef68f0e8ec26) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages` is not on npm any more, because no game needs it. Each release puts its built file on GitHub, as `studio-pages-v<version>`.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.57
  - @boardgame-studio/runtime-batch@0.1.0-next.57
  - @boardgame-studio/sdk@0.1.0-next.57
  - @boardgame-studio/studio-protocol@0.1.0-next.57

## 0.1.0-next.56

### Minor Changes

- [#281](https://github.com/boardgame-studio/core/pull/281) [`0138a4c`](https://github.com/boardgame-studio/core/commit/0138a4ccecb048f8c43e7bb9494bc03e9064b734) Thanks [@maleksandar](https://github.com/maleksandar)! - The theme and the parts of `studio-pages/ui` are now the design system, in the repository of the Studio. It is not on npm: a program that uses `studio-pages` installs `@boardgame-studio/design-system` from its GitHub release, and imports the parts, `theme.css` and `tailwind.css` from there.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.56
  - @boardgame-studio/runtime-batch@0.1.0-next.56
  - @boardgame-studio/sdk@0.1.0-next.56
  - @boardgame-studio/studio-protocol@0.1.0-next.56

## 0.1.0-next.55

### Patch Changes

- [#276](https://github.com/boardgame-studio/core/pull/276) [`fa184f0`](https://github.com/boardgame-studio/core/commit/fa184f056a5dc70eb25469e369bbbfe4d556e28b) Thanks [@maleksandar](https://github.com/maleksandar)! - An older build can lack a metric that `analytics.json` names. `fitAnalytics` reads the settings for it, and says what is missing. `bgs simulate --build` plays such a build, and the numbers of a replay keep the sections of the game. `bgs build` still refuses a name that does not exist.
- Updated dependencies [[`fa184f0`](https://github.com/boardgame-studio/core/commit/fa184f056a5dc70eb25469e369bbbfe4d556e28b)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.55
  - @boardgame-studio/core-engine@0.1.0-next.55
  - @boardgame-studio/sdk@0.1.0-next.55
  - @boardgame-studio/studio-protocol@0.1.0-next.55

## 0.1.0-next.54

### Patch Changes

- [#273](https://github.com/boardgame-studio/core/pull/273) [`bdb6b23`](https://github.com/boardgame-studio/core/commit/bdb6b23406f252bea38e85cc1e8263e8c3f98f7c) Thanks [@maleksandar](https://github.com/maleksandar)! - A match has a button for full screen, with a small tongue at the top that shows the bar again. The preview has the screens of popular devices, aspect ratios and any size (`useScreen`, `placeScreen`), instead of `SCREENS` and `getScale`. The keys of shortcuts show while `showKeys` says so, and not on hover. Lists of matches and reports can select several and delete them (`ui/selection`, `ui/select-box`), and `onDelete` of `Analytics` gets `matchIds`. `bgs simulate --build <version>` plays a build that is there, and `GET builds/<version>` says who can play it. The game page loads the renderer before the first match, and `ready` of a sound settles when the music plays, so that a renderer can wait with a large scene.
- Updated dependencies [[`bdb6b23`](https://github.com/boardgame-studio/core/commit/bdb6b23406f252bea38e85cc1e8263e8c3f98f7c)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.54
  - @boardgame-studio/core-engine@0.1.0-next.54
  - @boardgame-studio/runtime-batch@0.1.0-next.54
  - @boardgame-studio/sdk@0.1.0-next.54

## 0.1.0-next.53

### Patch Changes

- [#270](https://github.com/boardgame-studio/core/pull/270) [`3c1ae7b`](https://github.com/boardgame-studio/core/commit/3c1ae7bc23143ea6882cb6108ce85bf90d79ae01) Thanks [@maleksandar](https://github.com/maleksandar)! - The menu of a game can name the keyboard shortcut of each page, of the choice of another game and of folding. It shows on hover. While a game loads on the page Playtest, its logo is in the middle.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.53
  - @boardgame-studio/runtime-batch@0.1.0-next.53
  - @boardgame-studio/sdk@0.1.0-next.53
  - @boardgame-studio/studio-protocol@0.1.0-next.53

## 0.1.0-next.52

### Patch Changes

- Updated dependencies [[`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1)]:
  - @boardgame-studio/sdk@0.1.0-next.52
  - @boardgame-studio/core-engine@0.1.0-next.52
  - @boardgame-studio/runtime-batch@0.1.0-next.52
  - @boardgame-studio/studio-protocol@0.1.0-next.52

## 0.1.0-next.51

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.51
  - @boardgame-studio/runtime-batch@0.1.0-next.51
  - @boardgame-studio/sdk@0.1.0-next.51
  - @boardgame-studio/studio-protocol@0.1.0-next.51

## 0.1.0-next.50

### Patch Changes

- [#259](https://github.com/boardgame-studio/core/pull/259) [`e85168a`](https://github.com/boardgame-studio/core/commit/e85168a69ca559938f333958c4d336d312fa9e26) Thanks [@maleksandar](https://github.com/maleksandar)! - The logo in the top bar is bigger: 36 px instead of 28.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.50
  - @boardgame-studio/runtime-batch@0.1.0-next.50
  - @boardgame-studio/sdk@0.1.0-next.50
  - @boardgame-studio/studio-protocol@0.1.0-next.50

## 0.1.0-next.49

### Patch Changes

- [#256](https://github.com/boardgame-studio/core/pull/256) [`4b76f04`](https://github.com/boardgame-studio/core/commit/4b76f04adc5bac7390423e6baa0edd988e05ccbe) Thanks [@maleksandar](https://github.com/maleksandar)! - The light around something that runs turns again: the name of its keyframes was a keyword of CSS. In the menu of a project, a page where something runs has the same light instead of the dot (`isRunning`).

  The menu keeps its width beside wide content, and its dot takes no place.

  The website and the Studio have a logo each (`Logo` with `brand`): three cards, which are shuffled while a game loads. `LoadingGame` has `brand`, which is the Studio when nothing is given.

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.49
  - @boardgame-studio/runtime-batch@0.1.0-next.49
  - @boardgame-studio/sdk@0.1.0-next.49
  - @boardgame-studio/studio-protocol@0.1.0-next.49

## 0.1.0-next.48

### Patch Changes

- [#253](https://github.com/boardgame-studio/core/pull/253) [`10f6508`](https://github.com/boardgame-studio/core/commit/10f65086dae5c54c724f28e2769f977ef0eb6668) Thanks [@maleksandar](https://github.com/maleksandar)! - The site and the Studio share the card, the row and the cover of a project, the tools above a list, and the page Analytics. Tags stay in one line, with a limit. A select keeps a long text in one line. The list of projects in the menu always has a search, and shows covers. A saved match and a key go only after a question in a dialog.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.48
  - @boardgame-studio/runtime-batch@0.1.0-next.48
  - @boardgame-studio/sdk@0.1.0-next.48
  - @boardgame-studio/studio-protocol@0.1.0-next.48

## 0.1.0-next.47

### Patch Changes

- [#248](https://github.com/boardgame-studio/core/pull/248) [`a432e5b`](https://github.com/boardgame-studio/core/commit/a432e5bba65b978ed469466238860ddf2937186f) Thanks [@maleksandar](https://github.com/maleksandar)! - On a phone, a match has one bar with its commands or the controls of its replay, and no panel with tabs ([#221](https://github.com/boardgame-studio/core/issues/221)).

- [#251](https://github.com/boardgame-studio/core/pull/251) [`b2f71e4`](https://github.com/boardgame-studio/core/commit/b2f71e4033b0bddd890848bcaf783f39ec628b5a) Thanks [@maleksandar](https://github.com/maleksandar)! - The menu of a game stays folded or open on every page, and has no line above the AI. A result of a simulation can have a name. A disabled button can say why in a tooltip. A game loads behind a moving bar. The list of games says players, tags, version and the newest build. New games have an `AGENTS.md` for any coding agent. The AI Design Agent is now AIDA.

  Buttons, tags and controls have more color. The menu keeps its state on every page, its list of projects has a search, and a project opens on the page that was shown.

- Updated dependencies [[`b2f71e4`](https://github.com/boardgame-studio/core/commit/b2f71e4033b0bddd890848bcaf783f39ec628b5a)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.47
  - @boardgame-studio/core-engine@0.1.0-next.47
  - @boardgame-studio/runtime-batch@0.1.0-next.47
  - @boardgame-studio/sdk@0.1.0-next.47

## 0.1.0-next.46

### Minor Changes

- [#245](https://github.com/boardgame-studio/core/pull/245) [`b086751`](https://github.com/boardgame-studio/core/commit/b0867517736bfc4ec97f2ae97909d46b5d3706dd) Thanks [@maleksandar](https://github.com/maleksandar)! - - **AI:** `claude-sonnet-5-6` is the default model, and the settings say what an Opus model costs in comparison. A model that you chose stays.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.46
  - @boardgame-studio/runtime-batch@0.1.0-next.46
  - @boardgame-studio/sdk@0.1.0-next.46
  - @boardgame-studio/studio-protocol@0.1.0-next.46

## 0.1.0-next.45

### Minor Changes

- [#240](https://github.com/boardgame-studio/core/pull/240) [`316da9e`](https://github.com/boardgame-studio/core/commit/316da9e6cc8c22f57022d29b08c6c0d5fc6e7f4e) Thanks [@maleksandar](https://github.com/maleksandar)! - - **Guides:** the package has the guides for rules, clients, plugins and accessibility in its folder `guides`, so that a program such as the AI Design Agent of the Studio reads those of the version that a game uses.
  - **Pages:** `GuideText` shows a text in Markdown as the guides of a game look.
  - **Pages:** Guides can have code blocks, quotes and lists in lists. Names such as `two_words` stay as they are.
  - **Pages:** With `askAgent` and `onAsk`, a host offers to ask its agent about a match, at the move on the screen.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.45
  - @boardgame-studio/runtime-batch@0.1.0-next.45
  - @boardgame-studio/sdk@0.1.0-next.45
  - @boardgame-studio/studio-protocol@0.1.0-next.45

## 0.1.0-next.44

### Patch Changes

- [#237](https://github.com/boardgame-studio/core/pull/237) [`f638940`](https://github.com/boardgame-studio/core/commit/f6389401124089eff1e3461c97a7cc6ed1ba1a49) Thanks [@maleksandar](https://github.com/maleksandar)! - - **Colors:** a move with colored types has the color of the player in the middle: 2/5 type, 1/5 player, 2/5 type. This is so in the drawer of a replay, the timeline and the log.
  - **Narrow windows:** the focus ring of a tab in the `dock` is whole.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.44
  - @boardgame-studio/runtime-batch@0.1.0-next.44
  - @boardgame-studio/sdk@0.1.0-next.44
  - @boardgame-studio/studio-protocol@0.1.0-next.44

## 0.1.0-next.43

### Minor Changes

- [#233](https://github.com/boardgame-studio/core/pull/233) [`82d5350`](https://github.com/boardgame-studio/core/commit/82d53503a9cf603dd8b4b0a41948d05feece3a32) Thanks [@maleksandar](https://github.com/maleksandar)! - - **Colors:** in a match, a color belongs to a type of command or event, and not to single moves. It is in the list of types of the search, and counts for all matches of the game in this browser. A move whose command and events have several colors shows all of them.
  - **Search:** the list of types allows several types. The address of the page has each of them.
  - **Drawer of a replay:** the row of a player has the same height in every match. With a few moves, it was much too high.
  - **Graphs of a replay:** each has a maximum height. The values of the players are beside each other, and scroll when they do not fit.
  - **Narrow windows:** all tools and the controls of a replay are in one panel below the game, the `dock`, with tabs. In place of a strip at the side, the tabs stay when the panel is folded, and a click on one opens it. A page that lays out `MatchTools` itself gives the `dock` the place of the `drawer`, which `layout.css` does.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.43
  - @boardgame-studio/runtime-batch@0.1.0-next.43
  - @boardgame-studio/sdk@0.1.0-next.43
  - @boardgame-studio/studio-protocol@0.1.0-next.43

## 0.1.0-next.42

### Minor Changes

- [#230](https://github.com/boardgame-studio/core/pull/230) [`57129a5`](https://github.com/boardgame-studio/core/commit/57129a5ccedea7538da109e755e9f6d9ea213b4a) Thanks [@maleksandar](https://github.com/maleksandar)! - - **Timeline:** it goes from the first move to the last, and a click anywhere on a move opens it. In a replay, moves can be selected and get a color, suggested or from a color wheel, which their marks in the drawer have too. The browser keeps the colors in its local storage.
  - **Player bar:** the current player has their color of the timeline and the graphs. With `onShow`, a click on a player shows the game as they see it. `MatchTools` takes `colors` for games whose pieces have colors.
  - **Panels:** a small tab in the middle of the edge opens and folds the tools and the drawer, in place of a button. That a replay comes from another version is an icon with an explanation.
  - **Search:** without `shown`, `MatchTools` keeps the search in the address of the page.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.42
  - @boardgame-studio/runtime-batch@0.1.0-next.42
  - @boardgame-studio/sdk@0.1.0-next.42
  - @boardgame-studio/studio-protocol@0.1.0-next.42

## 0.1.0-next.41

### Minor Changes

- [#226](https://github.com/boardgame-studio/core/pull/226) [`ab1b935`](https://github.com/boardgame-studio/core/commit/ab1b935b0639bbe5998e54105beca38b86e45094) Thanks [@maleksandar](https://github.com/maleksandar)! - Log and Timeline show each player in their color of the graphs, and Timeline has the names of the players in place of their IDs. The events of a move step back behind it. A folded drawer has no warning sign for a match of an older engine, because nothing is wrong with it.

- [#226](https://github.com/boardgame-studio/core/pull/226) [`ab1b935`](https://github.com/boardgame-studio/core/commit/ab1b935b0639bbe5998e54105beca38b86e45094) Thanks [@maleksandar](https://github.com/maleksandar)! - The knob of a slider reaches both ends of its track, and the slider of a replay keeps its width. In an open drawer, it stands over the moves and the graphs, on the same line of time.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.41
  - @boardgame-studio/runtime-batch@0.1.0-next.41
  - @boardgame-studio/sdk@0.1.0-next.41
  - @boardgame-studio/studio-protocol@0.1.0-next.41

## 0.1.0-next.40

### Minor Changes

- [#223](https://github.com/boardgame-studio/core/pull/223) [`fe7cdac`](https://github.com/boardgame-studio/core/commit/fe7cdaca23f8dac10cf50772d088d9a7065110b6) Thanks [@maleksandar](https://github.com/maleksandar)! - A replay has a drawer below the game, with its controls, the moves of each player and a graph for each metric on one line of time. It replaces the tab Analysis, and the button "About this match" replaces the tab Match. Log and Timeline have a search, and Timeline shows events with their fields. A page that shows a game itself gives `MatchTools` its places with the class `match-layout`, which is in `tools.css`.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.40
  - @boardgame-studio/runtime-batch@0.1.0-next.40
  - @boardgame-studio/sdk@0.1.0-next.40
  - @boardgame-studio/studio-protocol@0.1.0-next.40

## 0.1.0-next.39

### Minor Changes

- [#219](https://github.com/boardgame-studio/core/pull/219) [`8c4eb9b`](https://github.com/boardgame-studio/core/commit/8c4eb9b2286065957ef1ff120a8c29aeb2f14441) Thanks [@maleksandar](https://github.com/maleksandar)! - The tab Analysis of a replay shows the numbers of the match at each move: turns, moves and choices, and all metrics of the game, with lines through the match.

  - `analyzeSteps` of the engine measures a replay at each revision. `analyzeInSandbox` and `checkAnalysis` of `runtime-batch` do it in a sandbox.
  - `MatchTools` takes `analysis`, `analytics` and the control `analyze`. Without the control, there is no tab.
  - The tools beside a match start as icons. `startsOpen` opens them at once, and `shown` says which match is on the screen.

### Patch Changes

- Updated dependencies [[`8c4eb9b`](https://github.com/boardgame-studio/core/commit/8c4eb9b2286065957ef1ff120a8c29aeb2f14441)]:
  - @boardgame-studio/core-engine@0.1.0-next.39
  - @boardgame-studio/runtime-batch@0.1.0-next.39
  - @boardgame-studio/studio-protocol@0.1.0-next.39
  - @boardgame-studio/sdk@0.1.0-next.39

## 0.1.0-next.38

### Minor Changes

- [#215](https://github.com/boardgame-studio/core/pull/215) [`d9fd2cf`](https://github.com/boardgame-studio/core/commit/d9fd2cf9f59d5786dd4db100ca6c8196bf90cee9) Thanks [@maleksandar](https://github.com/maleksandar)! - One calm look for the match tools, the Studio and the website. Near a game, only the game has color: a page has one filled button, and everything else is grey with the color of its purpose on the icon.

  - `studio-pages/theme.css` has all colors and fonts, and `studio-pages/tailwind.css` gives them to a page with Tailwind. A page that uses `tools.css` needs one of the two as well.
  - `studio-pages/ui/*` has the button, badge, card, dialog, field, menu, state, toaster and the card for something that runs.
  - `ProjectMenu` is the menu of a game at the side. It folds to icons, makes room for a match by itself, and becomes a drawer on a phone.
  - A host can give a `bar`, which is above the pages of a game when no match is on the screen. `TopBar` takes `links`.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.38
  - @boardgame-studio/runtime-batch@0.1.0-next.38
  - @boardgame-studio/sdk@0.1.0-next.38
  - @boardgame-studio/studio-protocol@0.1.0-next.38

## 0.1.0-next.37

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.37
  - @boardgame-studio/runtime-batch@0.1.0-next.37
  - @boardgame-studio/sdk@0.1.0-next.37
  - @boardgame-studio/studio-protocol@0.1.0-next.37

## 0.1.0-next.36

### Minor Changes

- [#208](https://github.com/boardgame-studio/core/pull/208) [`9e39305`](https://github.com/boardgame-studio/core/commit/9e393056046711bbb942ac18c085c170b01c79d7) Thanks [@maleksandar](https://github.com/maleksandar)! - The bar above a match is always one row. When not all players fit, it shows only the current player, with a dropdown that lists the others. `studio-pages/tools` exports it as `PlayerBar`. The speaker button has its style on such a page too.

- [#203](https://github.com/boardgame-studio/core/pull/203) [`0ade1bd`](https://github.com/boardgame-studio/core/commit/0ade1bd8b9b640ecc0eab1f32c8acb45db317d00) Thanks [@maleksandar](https://github.com/maleksandar)! - The host of a client in a browser has `sound`: the volumes that the player wants for effects and music, and their changes. The Studio sends them with each match, and lets the frame of a game play sound.

- [#205](https://github.com/boardgame-studio/core/pull/205) [`fbd672e`](https://github.com/boardgame-studio/core/commit/fbd672ef3bbf707cf0e0cbd770596a0a6ab50bff) Thanks [@maleksandar](https://github.com/maleksandar)! - A game that uses sound has a speaker button in the bar of its match. One click turns all sound off or on, and the menu beside it has the volumes of effects and music, for all games.

### Patch Changes

- Updated dependencies [[`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9), [`0ade1bd`](https://github.com/boardgame-studio/core/commit/0ade1bd8b9b640ecc0eab1f32c8acb45db317d00)]:
  - @boardgame-studio/sdk@0.1.0-next.36
  - @boardgame-studio/studio-protocol@0.1.0-next.36
  - @boardgame-studio/core-engine@0.1.0-next.36
  - @boardgame-studio/runtime-batch@0.1.0-next.36

## 0.1.0-next.35

### Patch Changes

- [#197](https://github.com/boardgame-studio/core/pull/197) [`ae32260`](https://github.com/boardgame-studio/core/commit/ae32260ca617ffdc01560c6c59f5ff8a2e6e473c) Thanks [@maleksandar](https://github.com/maleksandar)! - The settings show at a glance whether a key is stored. They say in each form what happened there, and the button that encrypts a key stands beside the text about the stored key.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.35
  - @boardgame-studio/runtime-batch@0.1.0-next.35
  - @boardgame-studio/sdk@0.1.0-next.35
  - @boardgame-studio/studio-protocol@0.1.0-next.35

## 0.1.0-next.34

### Minor Changes

- [#194](https://github.com/boardgame-studio/core/pull/194) [`fb61c35`](https://github.com/boardgame-studio/core/commit/fb61c3512513dbe317f62555970d91a59292a13c) Thanks [@maleksandar](https://github.com/maleksandar)! - Uploads are in `studio-project`, so the Studio app can send a build or a result without running code of the game. Every file of a build must fit the hash in its manifest, and no link is followed. The settings know keys that the app keeps encrypted. Builds and the local server run no configuration of PostCSS, and give the game no `.env` files.

### Patch Changes

- Updated dependencies [[`fb61c35`](https://github.com/boardgame-studio/core/commit/fb61c3512513dbe317f62555970d91a59292a13c)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.34
  - @boardgame-studio/core-engine@0.1.0-next.34
  - @boardgame-studio/runtime-batch@0.1.0-next.34
  - @boardgame-studio/sdk@0.1.0-next.34

## 0.1.0-next.33

### Patch Changes

- Updated dependencies [[`0765a61`](https://github.com/boardgame-studio/core/commit/0765a61d75bb4b7f78232cd54e603a7d3df13b51)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.33
  - @boardgame-studio/core-engine@0.1.0-next.33
  - @boardgame-studio/runtime-batch@0.1.0-next.33
  - @boardgame-studio/sdk@0.1.0-next.33

## 0.1.0-next.32

### Minor Changes

- [#188](https://github.com/boardgame-studio/core/pull/188) [`ea5297b`](https://github.com/boardgame-studio/core/commit/ea5297bd5c263f92ea3ffb8312c871f461b69c08) Thanks [@maleksandar](https://github.com/maleksandar)! - The page Replays can have a second view for the matches of simulations, which the program around the pages fills. A match that this program opens can be a part of the page Replays.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.32
  - @boardgame-studio/runtime-batch@0.1.0-next.32
  - @boardgame-studio/sdk@0.1.0-next.32
  - @boardgame-studio/studio-protocol@0.1.0-next.32

## 0.1.0-next.31

### Patch Changes

- [#183](https://github.com/boardgame-studio/core/pull/183) [`02e75ce`](https://github.com/boardgame-studio/core/commit/02e75ceb23f03ab5adb12e21dc823e3f42135423) Thanks [@maleksandar](https://github.com/maleksandar)! - A match that is started while the page of the game still loads begins when the page is ready. Before, nothing happened.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.31
  - @boardgame-studio/runtime-batch@0.1.0-next.31
  - @boardgame-studio/sdk@0.1.0-next.31
  - @boardgame-studio/studio-protocol@0.1.0-next.31

## 0.1.0-next.30

### Patch Changes

- [#180](https://github.com/boardgame-studio/core/pull/180) [`ec5f924`](https://github.com/boardgame-studio/core/commit/ec5f924258936e46b180dce660611ea2ec8baaff) Thanks [@maleksandar](https://github.com/maleksandar)! - A long page beside the menu no longer makes the window scroll, so the top bar stays. In the numbers of a match, a value of the whole match says so.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.30
  - @boardgame-studio/runtime-batch@0.1.0-next.30
  - @boardgame-studio/sdk@0.1.0-next.30
  - @boardgame-studio/studio-protocol@0.1.0-next.30

## 0.1.0-next.29

### Minor Changes

- [#177](https://github.com/boardgame-studio/core/pull/177) [`4231057`](https://github.com/boardgame-studio/core/commit/42310579f47e17423e94a9d6eb020d276fe2e824) Thanks [@maleksandar](https://github.com/maleksandar)! - A row in the lists of matches opens to show the numbers of its match: turns, moves, scores, and what the game tracks. The Studio plays the match again with its build for it.

### Patch Changes

- Updated dependencies [[`4231057`](https://github.com/boardgame-studio/core/commit/42310579f47e17423e94a9d6eb020d276fe2e824)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.29
  - @boardgame-studio/core-engine@0.1.0-next.29
  - @boardgame-studio/runtime-batch@0.1.0-next.29
  - @boardgame-studio/sdk@0.1.0-next.29

## 0.1.0-next.28

### Patch Changes

- [#174](https://github.com/boardgame-studio/core/pull/174) [`aed5760`](https://github.com/boardgame-studio/core/commit/aed5760dda4eb4ffcd603b657791b009a7a80d21) Thanks [@maleksandar](https://github.com/maleksandar)! - The dropdowns beside a match open above the tools again, on a page that uses `tools.css`.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.28
  - @boardgame-studio/runtime-batch@0.1.0-next.28
  - @boardgame-studio/sdk@0.1.0-next.28
  - @boardgame-studio/studio-protocol@0.1.0-next.28

## 0.1.0-next.27

### Patch Changes

- [#167](https://github.com/boardgame-studio/core/pull/167) [`2c824c6`](https://github.com/boardgame-studio/core/commit/2c824c6207df1fe50ecdfa594bbc7a30b55fabeb) Thanks [@maleksandar](https://github.com/maleksandar)! - `findKeyMatches` of `runtime-batch` finds the quickest, the longest, the closest and the clearest match of a simulation. The local server plays a match of a result again, and `studio-pages` opens it as a replay for the program around it (`recording`).

  `pairViews` puts the charts of two results beside each other, on the same scale and with the same colors. `drawChart` takes the width of the place for a chart.

  The controls of a playtest and of a replay have colors by what they do, and the collapsed sidebar of a replay has all of them.

- [#169](https://github.com/boardgame-studio/core/pull/169) [`269a23f`](https://github.com/boardgame-studio/core/commit/269a23f4d20aaad6c8efa3e69fa41a3ee04e9f5d) Thanks [@maleksandar](https://github.com/maleksandar)! - A playtest waits while you watch a replay, also one of another build, and then goes on from the same move.

- [#160](https://github.com/boardgame-studio/core/pull/160) [`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages` is the page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both. They have the look of the platform's site now, which is dark. The program around the page can add a menu with pages of its own, and a match goes on behind them.

  The form for a new match looks like the page Playtest of the site: play with bots, or against yourself in every seat. **Build** chooses what you play: your files as they are now, or one of your builds.

  Everything that the tools make for a game is in a folder for its version now, such as `.bgs/0.3.0`: the `build`, your `saves`, your `playtests` and the results of `simulations`. The Studio keeps each playtest as it goes on, and **Continue a match** on the page Playtest leads back into it. **Replays** has all matches, finished or not, of all builds or of one. A new build replaces the last one of the same version. Older files in `.bgs/bundle`, `.bgs/saves` and `.bgs/reports` stay, but the tools do not read them anymore.

  The tools beside a match have a border to drag. Past a point, or after a double click, they collapse, which leaves a narrow bar with undo, pause, restart and leave. You can paste the key for uploads in the settings.

- [#171](https://github.com/boardgame-studio/core/pull/171) [`cd22b5e`](https://github.com/boardgame-studio/core/commit/cd22b5e7ab5b1128f15f7e8e03559af79071709b) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages/tools` has the tools beside a match as one component (`MatchTools`), with a style for a page that has a look of its own (`tools.css`), and the end screen (`EndScreen`). `reportOf` makes what they show from a recording.

  `recordInSandbox` also gives the saved match, who saw each event and the log in the words of the game. With `last` it gives the end of a match that goes on, and what each player can do. `MoveLog` and `SightFinder` are in `core-engine` now.

  `connectMatch` can `reconnect` for another seat. A replay has buttons to the start and to the end.

  The filter on the page Replays stays after a replay.

- [#163](https://github.com/boardgame-studio/core/pull/163) [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f) Thanks [@maleksandar](https://github.com/maleksandar)! - The bar above a playtest shows the players, as on the platform's site: whose turn it is, who waits, and who is a bot or won.

  `bgs upload --build 0.3.0` sends a build that you have already. `bgs simulate --progress` says on lines of JSON how many matches are over, in all and in each thread, for a program that runs it. `studio-pages` gives the program around it the game with its bots, the builds, the results of simulations and the parts of its menu.

- Updated dependencies [[`2c824c6`](https://github.com/boardgame-studio/core/commit/2c824c6207df1fe50ecdfa594bbc7a30b55fabeb), [`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318), [`cd22b5e`](https://github.com/boardgame-studio/core/commit/cd22b5e7ab5b1128f15f7e8e03559af79071709b), [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.27
  - @boardgame-studio/studio-protocol@0.1.0-next.27
  - @boardgame-studio/sdk@0.1.0-next.27
  - @boardgame-studio/core-engine@0.1.0-next.27
