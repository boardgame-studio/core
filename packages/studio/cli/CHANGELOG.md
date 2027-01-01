# @boardgame-studio/studio-cli

## 0.1.0-next.59

### Patch Changes

- [#294](https://github.com/boardgame-studio/core/pull/294) [`dfce277`](https://github.com/boardgame-studio/core/commit/dfce27701a58bac35d73a25d5b8328f59bdd9251) Thanks [@maleksandar](https://github.com/maleksandar)! - A replay goes to another place at once: it does not wait for the animations of what it has left. While you drag the slider, only the newest place counts. The search in the log and the timeline finds fields, such as `company: "longshot"` or `price: >20`, and suggests the fields, types and values of the match.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.59
  - @boardgame-studio/renderer-protocol@0.1.0-next.59
  - @boardgame-studio/runtime-batch@0.1.0-next.59
  - @boardgame-studio/runtime-headless@0.1.0-next.59
  - @boardgame-studio/runtime-local@0.1.0-next.59
  - @boardgame-studio/sdk@0.1.0-next.59
  - @boardgame-studio/studio-project@0.1.0-next.59
  - @boardgame-studio/studio-protocol@0.1.0-next.59

## 0.1.0-next.58

### Patch Changes

- [#289](https://github.com/boardgame-studio/core/pull/289) [`b8182b7`](https://github.com/boardgame-studio/core/commit/b8182b72a1f4fa37a31f1a74f1baa8b77ed1086c) Thanks [@maleksandar](https://github.com/maleksandar)! - The guides are shorter, one for each topic. The CLI also brings GAME_FOLDER, BOTS, METRICS, TEACHING and TESTING.

- [#292](https://github.com/boardgame-studio/core/pull/292) [`85a6671`](https://github.com/boardgame-studio/core/commit/85a667136590f18c2b262ee53e774e249bfdf311) Thanks [@maleksandar](https://github.com/maleksandar)! - A replay of a playtest or a saved match uses the build of its version when the rules have changed since then.
- Updated dependencies [[`b8182b7`](https://github.com/boardgame-studio/core/commit/b8182b72a1f4fa37a31f1a74f1baa8b77ed1086c)]:
  - @boardgame-studio/studio-project@0.1.0-next.58
  - @boardgame-studio/core-engine@0.1.0-next.58
  - @boardgame-studio/renderer-protocol@0.1.0-next.58
  - @boardgame-studio/runtime-batch@0.1.0-next.58
  - @boardgame-studio/runtime-headless@0.1.0-next.58
  - @boardgame-studio/runtime-local@0.1.0-next.58
  - @boardgame-studio/sdk@0.1.0-next.58
  - @boardgame-studio/studio-protocol@0.1.0-next.58

## 0.1.0-next.57

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.57
  - @boardgame-studio/renderer-protocol@0.1.0-next.57
  - @boardgame-studio/runtime-batch@0.1.0-next.57
  - @boardgame-studio/runtime-headless@0.1.0-next.57
  - @boardgame-studio/runtime-local@0.1.0-next.57
  - @boardgame-studio/sdk@0.1.0-next.57
  - @boardgame-studio/studio-project@0.1.0-next.57
  - @boardgame-studio/studio-protocol@0.1.0-next.57

## 0.1.0-next.56

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.56
  - @boardgame-studio/renderer-protocol@0.1.0-next.56
  - @boardgame-studio/runtime-batch@0.1.0-next.56
  - @boardgame-studio/runtime-headless@0.1.0-next.56
  - @boardgame-studio/runtime-local@0.1.0-next.56
  - @boardgame-studio/sdk@0.1.0-next.56
  - @boardgame-studio/studio-project@0.1.0-next.56
  - @boardgame-studio/studio-protocol@0.1.0-next.56

## 0.1.0-next.55

### Patch Changes

- [#276](https://github.com/boardgame-studio/core/pull/276) [`fa184f0`](https://github.com/boardgame-studio/core/commit/fa184f056a5dc70eb25469e369bbbfe4d556e28b) Thanks [@maleksandar](https://github.com/maleksandar)! - An older build can lack a metric that `analytics.json` names. `fitAnalytics` reads the settings for it, and says what is missing. `bgs simulate --build` plays such a build, and the numbers of a replay keep the sections of the game. `bgs build` still refuses a name that does not exist.
- Updated dependencies [[`fa184f0`](https://github.com/boardgame-studio/core/commit/fa184f056a5dc70eb25469e369bbbfe4d556e28b)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.55
  - @boardgame-studio/core-engine@0.1.0-next.55
  - @boardgame-studio/renderer-protocol@0.1.0-next.55
  - @boardgame-studio/runtime-headless@0.1.0-next.55
  - @boardgame-studio/runtime-local@0.1.0-next.55
  - @boardgame-studio/sdk@0.1.0-next.55
  - @boardgame-studio/studio-project@0.1.0-next.55
  - @boardgame-studio/studio-protocol@0.1.0-next.55

## 0.1.0-next.54

### Patch Changes

- [#273](https://github.com/boardgame-studio/core/pull/273) [`bdb6b23`](https://github.com/boardgame-studio/core/commit/bdb6b23406f252bea38e85cc1e8263e8c3f98f7c) Thanks [@maleksandar](https://github.com/maleksandar)! - A match has a button for full screen, with a small tongue at the top that shows the bar again. The preview has the screens of popular devices, aspect ratios and any size (`useScreen`, `placeScreen`), instead of `SCREENS` and `getScale`. The keys of shortcuts show while `showKeys` says so, and not on hover. Lists of matches and reports can select several and delete them (`ui/selection`, `ui/select-box`), and `onDelete` of `Analytics` gets `matchIds`. `bgs simulate --build <version>` plays a build that is there, and `GET builds/<version>` says who can play it. The game page loads the renderer before the first match, and `ready` of a sound settles when the music plays, so that a renderer can wait with a large scene.
- Updated dependencies [[`bdb6b23`](https://github.com/boardgame-studio/core/commit/bdb6b23406f252bea38e85cc1e8263e8c3f98f7c)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.54
  - @boardgame-studio/studio-project@0.1.0-next.54
  - @boardgame-studio/core-engine@0.1.0-next.54
  - @boardgame-studio/renderer-protocol@0.1.0-next.54
  - @boardgame-studio/runtime-batch@0.1.0-next.54
  - @boardgame-studio/runtime-headless@0.1.0-next.54
  - @boardgame-studio/runtime-local@0.1.0-next.54
  - @boardgame-studio/sdk@0.1.0-next.54

## 0.1.0-next.53

### Patch Changes

- [#270](https://github.com/boardgame-studio/core/pull/270) [`3c1ae7b`](https://github.com/boardgame-studio/core/commit/3c1ae7bc23143ea6882cb6108ce85bf90d79ae01) Thanks [@maleksandar](https://github.com/maleksandar)! - The menu of a game can name the keyboard shortcut of each page, of the choice of another game and of folding. It shows on hover. While a game loads on the page Playtest, its logo is in the middle.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.53
  - @boardgame-studio/renderer-protocol@0.1.0-next.53
  - @boardgame-studio/runtime-batch@0.1.0-next.53
  - @boardgame-studio/runtime-headless@0.1.0-next.53
  - @boardgame-studio/runtime-local@0.1.0-next.53
  - @boardgame-studio/sdk@0.1.0-next.53
  - @boardgame-studio/studio-project@0.1.0-next.53
  - @boardgame-studio/studio-protocol@0.1.0-next.53

## 0.1.0-next.52

### Minor Changes

- [#267](https://github.com/boardgame-studio/core/pull/267) [`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can let players take back their own last command with `canTakeBack`, and a replay shows only the moves that count.

### Patch Changes

- Updated dependencies [[`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1)]:
  - @boardgame-studio/sdk@0.1.0-next.52
  - @boardgame-studio/core-engine@0.1.0-next.52
  - @boardgame-studio/runtime-batch@0.1.0-next.52
  - @boardgame-studio/renderer-protocol@0.1.0-next.52
  - @boardgame-studio/runtime-headless@0.1.0-next.52
  - @boardgame-studio/runtime-local@0.1.0-next.52
  - @boardgame-studio/studio-project@0.1.0-next.52
  - @boardgame-studio/studio-protocol@0.1.0-next.52

## 0.1.0-next.51

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.51
  - @boardgame-studio/renderer-protocol@0.1.0-next.51
  - @boardgame-studio/runtime-batch@0.1.0-next.51
  - @boardgame-studio/runtime-headless@0.1.0-next.51
  - @boardgame-studio/runtime-local@0.1.0-next.51
  - @boardgame-studio/sdk@0.1.0-next.51
  - @boardgame-studio/studio-project@0.1.0-next.51
  - @boardgame-studio/studio-protocol@0.1.0-next.51

## 0.1.0-next.50

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.50
  - @boardgame-studio/renderer-protocol@0.1.0-next.50
  - @boardgame-studio/runtime-batch@0.1.0-next.50
  - @boardgame-studio/runtime-headless@0.1.0-next.50
  - @boardgame-studio/runtime-local@0.1.0-next.50
  - @boardgame-studio/sdk@0.1.0-next.50
  - @boardgame-studio/studio-project@0.1.0-next.50
  - @boardgame-studio/studio-protocol@0.1.0-next.50

## 0.1.0-next.49

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.49
  - @boardgame-studio/renderer-protocol@0.1.0-next.49
  - @boardgame-studio/runtime-batch@0.1.0-next.49
  - @boardgame-studio/runtime-headless@0.1.0-next.49
  - @boardgame-studio/runtime-local@0.1.0-next.49
  - @boardgame-studio/sdk@0.1.0-next.49
  - @boardgame-studio/studio-project@0.1.0-next.49
  - @boardgame-studio/studio-protocol@0.1.0-next.49

## 0.1.0-next.48

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.48
  - @boardgame-studio/renderer-protocol@0.1.0-next.48
  - @boardgame-studio/runtime-batch@0.1.0-next.48
  - @boardgame-studio/runtime-headless@0.1.0-next.48
  - @boardgame-studio/runtime-local@0.1.0-next.48
  - @boardgame-studio/sdk@0.1.0-next.48
  - @boardgame-studio/studio-project@0.1.0-next.48
  - @boardgame-studio/studio-protocol@0.1.0-next.48

## 0.1.0-next.47

### Patch Changes

- [#251](https://github.com/boardgame-studio/core/pull/251) [`b2f71e4`](https://github.com/boardgame-studio/core/commit/b2f71e4033b0bddd890848bcaf783f39ec628b5a) Thanks [@maleksandar](https://github.com/maleksandar)! - The menu of a game stays folded or open on every page, and has no line above the AI. A result of a simulation can have a name. A disabled button can say why in a tooltip. A game loads behind a moving bar. The list of games says players, tags, version and the newest build. New games have an `AGENTS.md` for any coding agent. The AI Design Agent is now AIDA.

  Buttons, tags and controls have more color. The menu keeps its state on every page, its list of projects has a search, and a project opens on the page that was shown.

- Updated dependencies [[`b2f71e4`](https://github.com/boardgame-studio/core/commit/b2f71e4033b0bddd890848bcaf783f39ec628b5a)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.47
  - @boardgame-studio/studio-project@0.1.0-next.47
  - @boardgame-studio/core-engine@0.1.0-next.47
  - @boardgame-studio/renderer-protocol@0.1.0-next.47
  - @boardgame-studio/runtime-batch@0.1.0-next.47
  - @boardgame-studio/runtime-headless@0.1.0-next.47
  - @boardgame-studio/runtime-local@0.1.0-next.47
  - @boardgame-studio/sdk@0.1.0-next.47

## 0.1.0-next.46

### Minor Changes

- [#246](https://github.com/boardgame-studio/core/pull/246) [`6b1ac67`](https://github.com/boardgame-studio/core/commit/6b1ac67a0096d024f16ea8497e5884da6504dd12) Thanks [@maleksandar](https://github.com/maleksandar)! - - **Tests:** `checkPhone` checks that a client in HTML fits a small phone: nothing goes over the side, scrolling reaches everything, and buttons are large enough to tap.
  - **New games:** the table of the example scrolls when it is higher than its place, and has this test.

- [#245](https://github.com/boardgame-studio/core/pull/245) [`b086751`](https://github.com/boardgame-studio/core/commit/b0867517736bfc4ec97f2ae97909d46b5d3706dd) Thanks [@maleksandar](https://github.com/maleksandar)! - - **AI:** `claude-sonnet-5-6` is the default model, and the settings say what an Opus model costs in comparison. A model that you chose stays.

### Patch Changes

- Updated dependencies [[`b086751`](https://github.com/boardgame-studio/core/commit/b0867517736bfc4ec97f2ae97909d46b5d3706dd)]:
  - @boardgame-studio/studio-project@0.1.0-next.46
  - @boardgame-studio/core-engine@0.1.0-next.46
  - @boardgame-studio/renderer-protocol@0.1.0-next.46
  - @boardgame-studio/runtime-batch@0.1.0-next.46
  - @boardgame-studio/runtime-headless@0.1.0-next.46
  - @boardgame-studio/runtime-local@0.1.0-next.46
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
  - @boardgame-studio/renderer-protocol@0.1.0-next.45
  - @boardgame-studio/runtime-batch@0.1.0-next.45
  - @boardgame-studio/runtime-headless@0.1.0-next.45
  - @boardgame-studio/runtime-local@0.1.0-next.45
  - @boardgame-studio/sdk@0.1.0-next.45
  - @boardgame-studio/studio-project@0.1.0-next.45
  - @boardgame-studio/studio-protocol@0.1.0-next.45

## 0.1.0-next.44

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.44
  - @boardgame-studio/renderer-protocol@0.1.0-next.44
  - @boardgame-studio/runtime-batch@0.1.0-next.44
  - @boardgame-studio/runtime-headless@0.1.0-next.44
  - @boardgame-studio/runtime-local@0.1.0-next.44
  - @boardgame-studio/sdk@0.1.0-next.44
  - @boardgame-studio/studio-project@0.1.0-next.44
  - @boardgame-studio/studio-protocol@0.1.0-next.44

## 0.1.0-next.43

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.43
  - @boardgame-studio/renderer-protocol@0.1.0-next.43
  - @boardgame-studio/runtime-batch@0.1.0-next.43
  - @boardgame-studio/runtime-headless@0.1.0-next.43
  - @boardgame-studio/runtime-local@0.1.0-next.43
  - @boardgame-studio/sdk@0.1.0-next.43
  - @boardgame-studio/studio-project@0.1.0-next.43
  - @boardgame-studio/studio-protocol@0.1.0-next.43

## 0.1.0-next.42

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.42
  - @boardgame-studio/renderer-protocol@0.1.0-next.42
  - @boardgame-studio/runtime-batch@0.1.0-next.42
  - @boardgame-studio/runtime-headless@0.1.0-next.42
  - @boardgame-studio/runtime-local@0.1.0-next.42
  - @boardgame-studio/sdk@0.1.0-next.42
  - @boardgame-studio/studio-project@0.1.0-next.42
  - @boardgame-studio/studio-protocol@0.1.0-next.42

## 0.1.0-next.41

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.41
  - @boardgame-studio/renderer-protocol@0.1.0-next.41
  - @boardgame-studio/runtime-batch@0.1.0-next.41
  - @boardgame-studio/runtime-headless@0.1.0-next.41
  - @boardgame-studio/runtime-local@0.1.0-next.41
  - @boardgame-studio/sdk@0.1.0-next.41
  - @boardgame-studio/studio-project@0.1.0-next.41
  - @boardgame-studio/studio-protocol@0.1.0-next.41

## 0.1.0-next.40

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.40
  - @boardgame-studio/renderer-protocol@0.1.0-next.40
  - @boardgame-studio/runtime-batch@0.1.0-next.40
  - @boardgame-studio/runtime-headless@0.1.0-next.40
  - @boardgame-studio/runtime-local@0.1.0-next.40
  - @boardgame-studio/sdk@0.1.0-next.40
  - @boardgame-studio/studio-project@0.1.0-next.40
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
  - @boardgame-studio/runtime-headless@0.1.0-next.39
  - @boardgame-studio/runtime-local@0.1.0-next.39
  - @boardgame-studio/studio-project@0.1.0-next.39
  - @boardgame-studio/renderer-protocol@0.1.0-next.39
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
  - @boardgame-studio/renderer-protocol@0.1.0-next.38
  - @boardgame-studio/runtime-batch@0.1.0-next.38
  - @boardgame-studio/runtime-headless@0.1.0-next.38
  - @boardgame-studio/runtime-local@0.1.0-next.38
  - @boardgame-studio/sdk@0.1.0-next.38
  - @boardgame-studio/studio-project@0.1.0-next.38
  - @boardgame-studio/studio-protocol@0.1.0-next.38

## 0.1.0-next.37

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.37
  - @boardgame-studio/renderer-protocol@0.1.0-next.37
  - @boardgame-studio/runtime-batch@0.1.0-next.37
  - @boardgame-studio/runtime-headless@0.1.0-next.37
  - @boardgame-studio/runtime-local@0.1.0-next.37
  - @boardgame-studio/sdk@0.1.0-next.37
  - @boardgame-studio/studio-project@0.1.0-next.37
  - @boardgame-studio/studio-protocol@0.1.0-next.37

## 0.1.0-next.36

### Minor Changes

- [#208](https://github.com/boardgame-studio/core/pull/208) [`9e39305`](https://github.com/boardgame-studio/core/commit/9e393056046711bbb942ac18c085c170b01c79d7) Thanks [@maleksandar](https://github.com/maleksandar)! - The bar above a match is always one row. When not all players fit, it shows only the current player, with a dropdown that lists the others. `studio-pages/tools` exports it as `PlayerBar`. The speaker button has its style on such a page too.

- [#204](https://github.com/boardgame-studio/core/pull/204) [`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9) Thanks [@maleksandar](https://github.com/maleksandar)! - A plugin that plays the sound effects and the music of a game in every kind of client. A plugin can have the level `audio`. `bgs build` names assets of more than 5 MB.

- [#203](https://github.com/boardgame-studio/core/pull/203) [`0ade1bd`](https://github.com/boardgame-studio/core/commit/0ade1bd8b9b640ecc0eab1f32c8acb45db317d00) Thanks [@maleksandar](https://github.com/maleksandar)! - The host of a client in a browser has `sound`: the volumes that the player wants for effects and music, and their changes. The Studio sends them with each match, and lets the frame of a game play sound.

### Patch Changes

- Updated dependencies [[`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9), [`0ade1bd`](https://github.com/boardgame-studio/core/commit/0ade1bd8b9b640ecc0eab1f32c8acb45db317d00)]:
  - @boardgame-studio/sdk@0.1.0-next.36
  - @boardgame-studio/renderer-protocol@0.1.0-next.36
  - @boardgame-studio/studio-protocol@0.1.0-next.36
  - @boardgame-studio/core-engine@0.1.0-next.36
  - @boardgame-studio/runtime-batch@0.1.0-next.36
  - @boardgame-studio/runtime-headless@0.1.0-next.36
  - @boardgame-studio/runtime-local@0.1.0-next.36
  - @boardgame-studio/studio-project@0.1.0-next.36

## 0.1.0-next.35

### Patch Changes

- [#197](https://github.com/boardgame-studio/core/pull/197) [`ae32260`](https://github.com/boardgame-studio/core/commit/ae32260ca617ffdc01560c6c59f5ff8a2e6e473c) Thanks [@maleksandar](https://github.com/maleksandar)! - The settings show at a glance whether a key is stored. They say in each form what happened there, and the button that encrypts a key stands beside the text about the stored key.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.35
  - @boardgame-studio/renderer-protocol@0.1.0-next.35
  - @boardgame-studio/runtime-batch@0.1.0-next.35
  - @boardgame-studio/runtime-headless@0.1.0-next.35
  - @boardgame-studio/runtime-local@0.1.0-next.35
  - @boardgame-studio/sdk@0.1.0-next.35
  - @boardgame-studio/studio-project@0.1.0-next.35
  - @boardgame-studio/studio-protocol@0.1.0-next.35

## 0.1.0-next.34

### Minor Changes

- [#194](https://github.com/boardgame-studio/core/pull/194) [`fb61c35`](https://github.com/boardgame-studio/core/commit/fb61c3512513dbe317f62555970d91a59292a13c) Thanks [@maleksandar](https://github.com/maleksandar)! - Uploads are in `studio-project`, so the Studio app can send a build or a result without running code of the game. Every file of a build must fit the hash in its manifest, and no link is followed. The settings know keys that the app keeps encrypted. Builds and the local server run no configuration of PostCSS, and give the game no `.env` files.

### Patch Changes

- Updated dependencies [[`fb61c35`](https://github.com/boardgame-studio/core/commit/fb61c3512513dbe317f62555970d91a59292a13c)]:
  - @boardgame-studio/studio-project@0.1.0-next.34
  - @boardgame-studio/studio-protocol@0.1.0-next.34
  - @boardgame-studio/core-engine@0.1.0-next.34
  - @boardgame-studio/renderer-protocol@0.1.0-next.34
  - @boardgame-studio/runtime-batch@0.1.0-next.34
  - @boardgame-studio/runtime-headless@0.1.0-next.34
  - @boardgame-studio/runtime-local@0.1.0-next.34
  - @boardgame-studio/sdk@0.1.0-next.34

## 0.1.0-next.33

### Minor Changes

- [#191](https://github.com/boardgame-studio/core/pull/191) [`0765a61`](https://github.com/boardgame-studio/core/commit/0765a61d75bb4b7f78232cd54e603a7d3df13b51) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs serve` opens no port. Its connections come from the Studio app through a pipe, so it can run in a sandbox. The servers of the games in `bgs dev` and `bgs studio` have no ports of their own either.

### Patch Changes

- Updated dependencies [[`0765a61`](https://github.com/boardgame-studio/core/commit/0765a61d75bb4b7f78232cd54e603a7d3df13b51)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.33
  - @boardgame-studio/studio-project@0.1.0-next.33
  - @boardgame-studio/core-engine@0.1.0-next.33
  - @boardgame-studio/renderer-protocol@0.1.0-next.33
  - @boardgame-studio/runtime-batch@0.1.0-next.33
  - @boardgame-studio/runtime-headless@0.1.0-next.33
  - @boardgame-studio/runtime-local@0.1.0-next.33
  - @boardgame-studio/sdk@0.1.0-next.33

## 0.1.0-next.32

### Minor Changes

- [#187](https://github.com/boardgame-studio/core/pull/187) [`0910100`](https://github.com/boardgame-studio/core/commit/091010096220916fbf77886a7be4c815c6a926cd) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs simulate` writes the HTML page of a report only with `--page`. The page has a security policy now, so only its own script can run.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.32
  - @boardgame-studio/renderer-protocol@0.1.0-next.32
  - @boardgame-studio/runtime-batch@0.1.0-next.32
  - @boardgame-studio/runtime-headless@0.1.0-next.32
  - @boardgame-studio/runtime-local@0.1.0-next.32
  - @boardgame-studio/sdk@0.1.0-next.32
  - @boardgame-studio/studio-project@0.1.0-next.32
  - @boardgame-studio/studio-protocol@0.1.0-next.32

## 0.1.0-next.31

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.31
  - @boardgame-studio/renderer-protocol@0.1.0-next.31
  - @boardgame-studio/runtime-batch@0.1.0-next.31
  - @boardgame-studio/runtime-headless@0.1.0-next.31
  - @boardgame-studio/runtime-local@0.1.0-next.31
  - @boardgame-studio/sdk@0.1.0-next.31
  - @boardgame-studio/studio-project@0.1.0-next.31
  - @boardgame-studio/studio-protocol@0.1.0-next.31

## 0.1.0-next.30

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.30
  - @boardgame-studio/renderer-protocol@0.1.0-next.30
  - @boardgame-studio/runtime-batch@0.1.0-next.30
  - @boardgame-studio/runtime-headless@0.1.0-next.30
  - @boardgame-studio/runtime-local@0.1.0-next.30
  - @boardgame-studio/sdk@0.1.0-next.30
  - @boardgame-studio/studio-project@0.1.0-next.30
  - @boardgame-studio/studio-protocol@0.1.0-next.30

## 0.1.0-next.29

### Minor Changes

- [#177](https://github.com/boardgame-studio/core/pull/177) [`4231057`](https://github.com/boardgame-studio/core/commit/42310579f47e17423e94a9d6eb020d276fe2e824) Thanks [@maleksandar](https://github.com/maleksandar)! - A row in the lists of matches opens to show the numbers of its match: turns, moves, scores, and what the game tracks. The Studio plays the match again with its build for it.

### Patch Changes

- Updated dependencies [[`4231057`](https://github.com/boardgame-studio/core/commit/42310579f47e17423e94a9d6eb020d276fe2e824)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.29
  - @boardgame-studio/studio-project@0.1.0-next.29
  - @boardgame-studio/core-engine@0.1.0-next.29
  - @boardgame-studio/renderer-protocol@0.1.0-next.29
  - @boardgame-studio/runtime-batch@0.1.0-next.29
  - @boardgame-studio/runtime-headless@0.1.0-next.29
  - @boardgame-studio/runtime-local@0.1.0-next.29
  - @boardgame-studio/sdk@0.1.0-next.29

## 0.1.0-next.28

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.28
  - @boardgame-studio/renderer-protocol@0.1.0-next.28
  - @boardgame-studio/runtime-batch@0.1.0-next.28
  - @boardgame-studio/runtime-headless@0.1.0-next.28
  - @boardgame-studio/runtime-local@0.1.0-next.28
  - @boardgame-studio/sdk@0.1.0-next.28
  - @boardgame-studio/studio-project@0.1.0-next.28
  - @boardgame-studio/studio-protocol@0.1.0-next.28

## 0.1.0-next.27

### Patch Changes

- [#167](https://github.com/boardgame-studio/core/pull/167) [`2c824c6`](https://github.com/boardgame-studio/core/commit/2c824c6207df1fe50ecdfa594bbc7a30b55fabeb) Thanks [@maleksandar](https://github.com/maleksandar)! - `findKeyMatches` of `runtime-batch` finds the quickest, the longest, the closest and the clearest match of a simulation. The local server plays a match of a result again, and `studio-pages` opens it as a replay for the program around it (`recording`).

  `pairViews` puts the charts of two results beside each other, on the same scale and with the same colors. `drawChart` takes the width of the place for a chart.

  The controls of a playtest and of a replay have colors by what they do, and the collapsed sidebar of a replay has all of them.

- [#160](https://github.com/boardgame-studio/core/pull/160) [`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages` is the page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both. They have the look of the platform's site now, which is dark. The program around the page can add a menu with pages of its own, and a match goes on behind them.

  The form for a new match looks like the page Playtest of the site: play with bots, or against yourself in every seat. **Build** chooses what you play: your files as they are now, or one of your builds.

  Everything that the tools make for a game is in a folder for its version now, such as `.bgs/0.3.0`: the `build`, your `saves`, your `playtests` and the results of `simulations`. The Studio keeps each playtest as it goes on, and **Continue a match** on the page Playtest leads back into it. **Replays** has all matches, finished or not, of all builds or of one. A new build replaces the last one of the same version. Older files in `.bgs/bundle`, `.bgs/saves` and `.bgs/reports` stay, but the tools do not read them anymore.

  The tools beside a match have a border to drag. Past a point, or after a double click, they collapse, which leaves a narrow bar with undo, pause, restart and leave. You can paste the key for uploads in the settings.

- [#163](https://github.com/boardgame-studio/core/pull/163) [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f) Thanks [@maleksandar](https://github.com/maleksandar)! - The bar above a playtest shows the players, as on the platform's site: whose turn it is, who waits, and who is a bot or won.

  `bgs upload --build 0.3.0` sends a build that you have already. `bgs simulate --progress` says on lines of JSON how many matches are over, in all and in each thread, for a program that runs it. `studio-pages` gives the program around it the game with its bots, the builds, the results of simulations and the parts of its menu.

- Updated dependencies [[`2c824c6`](https://github.com/boardgame-studio/core/commit/2c824c6207df1fe50ecdfa594bbc7a30b55fabeb), [`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318), [`cd22b5e`](https://github.com/boardgame-studio/core/commit/cd22b5e7ab5b1128f15f7e8e03559af79071709b), [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.27
  - @boardgame-studio/studio-protocol@0.1.0-next.27
  - @boardgame-studio/sdk@0.1.0-next.27
  - @boardgame-studio/studio-project@0.1.0-next.27
  - @boardgame-studio/core-engine@0.1.0-next.27
  - @boardgame-studio/renderer-protocol@0.1.0-next.27
  - @boardgame-studio/runtime-headless@0.1.0-next.27
  - @boardgame-studio/runtime-local@0.1.0-next.27

## 0.1.0-next.26

### Patch Changes

- [#157](https://github.com/boardgame-studio/core/pull/157) [`3399c61`](https://github.com/boardgame-studio/core/commit/3399c61d7ae1193c0922e2cc61545f4746ef99a4) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs serve` runs one game for the coming Studio app: on a free port, without the list of games, and until the app is gone. `CONTRACT_VERSION` of `studio-protocol` replaces `MESSAGE_VERSION`: one number for the messages, the local API and the line that `bgs serve` prints, which `readServedGame` reads.
- Updated dependencies [[`3399c61`](https://github.com/boardgame-studio/core/commit/3399c61d7ae1193c0922e2cc61545f4746ef99a4)]:
  - @boardgame-studio/studio-protocol@0.1.0-next.26
  - @boardgame-studio/studio-project@0.1.0-next.26
  - @boardgame-studio/core-engine@0.1.0-next.26
  - @boardgame-studio/renderer-protocol@0.1.0-next.26
  - @boardgame-studio/runtime-batch@0.1.0-next.26
  - @boardgame-studio/runtime-headless@0.1.0-next.26
  - @boardgame-studio/runtime-local@0.1.0-next.26
  - @boardgame-studio/sdk@0.1.0-next.26

## 0.1.0-next.25

### Patch Changes

- [#155](https://github.com/boardgame-studio/core/pull/155) [`6968cf3`](https://github.com/boardgame-studio/core/commit/6968cf353f44c0f3565243b20211246ddca52bcf) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build --upload` sends only the finished build, and no longer the source of the game. The platform keeps no source. `analytics.json` still goes beside the build, because it chooses the charts there. The platform takes results of a simulation only when it has their build.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.25
  - @boardgame-studio/renderer-protocol@0.1.0-next.25
  - @boardgame-studio/runtime-batch@0.1.0-next.25
  - @boardgame-studio/runtime-headless@0.1.0-next.25
  - @boardgame-studio/runtime-local@0.1.0-next.25
  - @boardgame-studio/sdk@0.1.0-next.25
  - @boardgame-studio/studio-project@0.1.0-next.25
  - @boardgame-studio/studio-protocol@0.1.0-next.25

## 0.1.0-next.24

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/runtime-batch@0.1.0-next.24
  - @boardgame-studio/core-engine@0.1.0-next.24
  - @boardgame-studio/renderer-protocol@0.1.0-next.24
  - @boardgame-studio/runtime-headless@0.1.0-next.24
  - @boardgame-studio/runtime-local@0.1.0-next.24
  - @boardgame-studio/sdk@0.1.0-next.24
  - @boardgame-studio/studio-project@0.1.0-next.24
  - @boardgame-studio/studio-protocol@0.1.0-next.24

## 0.1.0-next.23

### Patch Changes

- [#148](https://github.com/boardgame-studio/core/pull/148) [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have a tutorial: `core/src/tutorial/index.ts` with the steps from `defineTutorial`. It teaches in a real match, where the player gets one short text and only the moves that fit it. The Studio shows a "Learn to play" button, `bgs build` puts the tutorial into the bundle, and `checkTutorial` of the test kit plays it to find steps that do not work. Clients need no change, and can show the lesson themselves with `showsLessons`.
- Updated dependencies [[`73f329a`](https://github.com/boardgame-studio/core/commit/73f329a18353a8aea5744b41ee53af661ea5e334), [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3)]:
  - @boardgame-studio/sdk@0.1.0-next.23
  - @boardgame-studio/core-engine@0.1.0-next.23
  - @boardgame-studio/renderer-protocol@0.1.0-next.23
  - @boardgame-studio/studio-project@0.1.0-next.23
  - @boardgame-studio/studio-protocol@0.1.0-next.23
  - @boardgame-studio/runtime-batch@0.1.0-next.23
  - @boardgame-studio/runtime-headless@0.1.0-next.23
  - @boardgame-studio/runtime-local@0.1.0-next.23

## 0.1.0-next.22

### Patch Changes

- [#143](https://github.com/boardgame-studio/core/pull/143) [`920bd90`](https://github.com/boardgame-studio/core/commit/920bd909ae30b0e0eac9e775bc6f62c28b8b6fc0) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build --upload` sends only the files that belong to the game: `core/`, `client/`, `docs/`, the files of a game beside them, and what the build used. Lock files, test settings and tooling stay on the computer.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.22
  - @boardgame-studio/renderer-protocol@0.1.0-next.22
  - @boardgame-studio/runtime-batch@0.1.0-next.22
  - @boardgame-studio/runtime-headless@0.1.0-next.22
  - @boardgame-studio/runtime-local@0.1.0-next.22
  - @boardgame-studio/sdk@0.1.0-next.22
  - @boardgame-studio/studio-project@0.1.0-next.22
  - @boardgame-studio/studio-protocol@0.1.0-next.22

## 0.1.0-next.21

### Patch Changes

- [#139](https://github.com/boardgame-studio/core/pull/139) [`6ea3f08`](https://github.com/boardgame-studio/core/commit/6ea3f08a5138d2a237437ab14fc76747c8389734) Thanks [@maleksandar](https://github.com/maleksandar)! - Removes exports that nothing used. The documents of the project moved: the decisions are in `docs/decisions`, one document for each topic.
- Updated dependencies [[`6ea3f08`](https://github.com/boardgame-studio/core/commit/6ea3f08a5138d2a237437ab14fc76747c8389734)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.21
  - @boardgame-studio/core-engine@0.1.0-next.21
  - @boardgame-studio/renderer-protocol@0.1.0-next.21
  - @boardgame-studio/runtime-headless@0.1.0-next.21
  - @boardgame-studio/runtime-local@0.1.0-next.21
  - @boardgame-studio/sdk@0.1.0-next.21
  - @boardgame-studio/studio-project@0.1.0-next.21
  - @boardgame-studio/studio-protocol@0.1.0-next.21

## 0.1.0-next.20

### Patch Changes

- [#135](https://github.com/boardgame-studio/core/pull/135) [`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78) Thanks [@maleksandar](https://github.com/maleksandar)! - Every game that lists its actions offers the bot `Random` in a sandbox too, in the description of a bundle and in a match, unless it has a random bot of its own. `offerBots` and `RANDOM_BOT` share the rule between hosts.
- Updated dependencies [[`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78)]:
  - @boardgame-studio/sdk@0.1.0-next.20
  - @boardgame-studio/runtime-batch@0.1.0-next.20
  - @boardgame-studio/core-engine@0.1.0-next.20
  - @boardgame-studio/renderer-protocol@0.1.0-next.20
  - @boardgame-studio/runtime-headless@0.1.0-next.20
  - @boardgame-studio/runtime-local@0.1.0-next.20
  - @boardgame-studio/studio-project@0.1.0-next.20
  - @boardgame-studio/studio-protocol@0.1.0-next.20

## 0.1.0-next.19

### Patch Changes

- Updated dependencies [[`edc58b5`](https://github.com/boardgame-studio/core/commit/edc58b5c37f407a41b24a0e2ada775795732526d)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.19
  - @boardgame-studio/core-engine@0.1.0-next.19
  - @boardgame-studio/renderer-protocol@0.1.0-next.19
  - @boardgame-studio/runtime-headless@0.1.0-next.19
  - @boardgame-studio/runtime-local@0.1.0-next.19
  - @boardgame-studio/sdk@0.1.0-next.19
  - @boardgame-studio/studio-project@0.1.0-next.19
  - @boardgame-studio/studio-protocol@0.1.0-next.19

## 0.1.0-next.18

### Patch Changes

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can list the colors of its pieces, `colors` in `game.json`, and each seat chooses one before a match. Clients get them as `colors` in every update, beside the names. `assignColors` gives a free color to who chose none.

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have spectators: `spectators` of `defineGame` says what someone without a seat sees, and `checkGame` checks that it is only what every player knows. Updates for them have the `playerId` `SPECTATOR_ID`. The sandbox and a recording give them for each revision, a description says whether a game has them, and "Show as" in the Studio shows them.
- Updated dependencies [[`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4), [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4), [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4)]:
  - @boardgame-studio/sdk@0.1.0-next.18
  - @boardgame-studio/core-engine@0.1.0-next.18
  - @boardgame-studio/renderer-protocol@0.1.0-next.18
  - @boardgame-studio/runtime-local@0.1.0-next.18
  - @boardgame-studio/studio-protocol@0.1.0-next.18
  - @boardgame-studio/studio-project@0.1.0-next.18
  - @boardgame-studio/runtime-batch@0.1.0-next.18
  - @boardgame-studio/runtime-headless@0.1.0-next.18

## 0.1.0-next.17

### Patch Changes

- [#124](https://github.com/boardgame-studio/core/pull/124) [`4a19ee0`](https://github.com/boardgame-studio/core/commit/4a19ee0f5b6fc8986b4528939998671d2dfa7f89) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build` says when a change needs a major version: other players, another version of the rules, or options with which settings from before do not work. Below 1.0.0 a minor version is enough. `findBreakingChanges`, `mayBreak` and `nextBreakingVersion` of the SDK have the rules, for hosts. A build that fails no longer leaves half a bundle, which stopped the next build.
- Updated dependencies [[`4a19ee0`](https://github.com/boardgame-studio/core/commit/4a19ee0f5b6fc8986b4528939998671d2dfa7f89)]:
  - @boardgame-studio/sdk@0.1.0-next.17
  - @boardgame-studio/core-engine@0.1.0-next.17
  - @boardgame-studio/renderer-protocol@0.1.0-next.17
  - @boardgame-studio/runtime-batch@0.1.0-next.17
  - @boardgame-studio/runtime-headless@0.1.0-next.17
  - @boardgame-studio/runtime-local@0.1.0-next.17
  - @boardgame-studio/studio-project@0.1.0-next.17
  - @boardgame-studio/studio-protocol@0.1.0-next.17

## 0.1.0-next.16

### Patch Changes

- [#121](https://github.com/boardgame-studio/core/pull/121) [`830d1b6`](https://github.com/boardgame-studio/core/commit/830d1b638b1e16af16e634ee44435d8836d8e233) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build` asks what the build changes, and writes the next version to `game.json`. `--patch`, `--minor`, `--major` and `--keep` answer without the question, and without a terminal the version stays. `bgs build --upload` sends the build and its source to the platform, where only its owner sees it until they release it.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.16
  - @boardgame-studio/renderer-protocol@0.1.0-next.16
  - @boardgame-studio/runtime-batch@0.1.0-next.16
  - @boardgame-studio/runtime-headless@0.1.0-next.16
  - @boardgame-studio/runtime-local@0.1.0-next.16
  - @boardgame-studio/sdk@0.1.0-next.16
  - @boardgame-studio/studio-project@0.1.0-next.16
  - @boardgame-studio/studio-protocol@0.1.0-next.16

## 0.1.0-next.15

### Patch Changes

- [#118](https://github.com/boardgame-studio/core/pull/118) [`8e91b21`](https://github.com/boardgame-studio/core/commit/8e91b211d5344f76d3df13c13edfbb9df5828f61) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have a version for people in `game.json`, such as `"version": "1.2.0"`. It is in the manifest of the build and in its name.
- Updated dependencies [[`8e91b21`](https://github.com/boardgame-studio/core/commit/8e91b211d5344f76d3df13c13edfbb9df5828f61)]:
  - @boardgame-studio/sdk@0.1.0-next.15
  - @boardgame-studio/studio-project@0.1.0-next.15
  - @boardgame-studio/core-engine@0.1.0-next.15
  - @boardgame-studio/renderer-protocol@0.1.0-next.15
  - @boardgame-studio/runtime-batch@0.1.0-next.15
  - @boardgame-studio/runtime-headless@0.1.0-next.15
  - @boardgame-studio/runtime-local@0.1.0-next.15
  - @boardgame-studio/studio-protocol@0.1.0-next.15

## 0.1.0-next.14

### Patch Changes

- [#116](https://github.com/boardgame-studio/core/pull/116) [`8edc49d`](https://github.com/boardgame-studio/core/commit/8edc49df8ac570f0936fcf632e066619b5441bee) Thanks [@maleksandar](https://github.com/maleksandar)! - Version 4 of `game.json`: the Studio and `bgs build` find the rules, bots, metrics, clients, assets, cover, background and guides in their standard places, and the file names a path only for a part that is elsewhere. Older versions keep their meaning. Bundles have version 3, with a cover and a background, and their content hash covers the whole manifest.
- Updated dependencies [[`8edc49d`](https://github.com/boardgame-studio/core/commit/8edc49df8ac570f0936fcf632e066619b5441bee)]:
  - @boardgame-studio/sdk@0.1.0-next.14
  - @boardgame-studio/studio-project@0.1.0-next.14
  - @boardgame-studio/studio-protocol@0.1.0-next.14
  - @boardgame-studio/core-engine@0.1.0-next.14
  - @boardgame-studio/renderer-protocol@0.1.0-next.14
  - @boardgame-studio/runtime-batch@0.1.0-next.14
  - @boardgame-studio/runtime-headless@0.1.0-next.14
  - @boardgame-studio/runtime-local@0.1.0-next.14

## 0.1.0-next.13

### Patch Changes

- [#114](https://github.com/boardgame-studio/core/pull/114) [`8c16e0f`](https://github.com/boardgame-studio/core/commit/8c16e0f9231b15f6d2682e8bb0a954b9bb7686ad) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs simulate --upload` sends its report to the Simulation Lab of the platform, and `bgs upload` sends an earlier one. `bgs login --upload-key` keeps the key for it in `~/.boardgame-studio/.env`.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.13
  - @boardgame-studio/renderer-protocol@0.1.0-next.13
  - @boardgame-studio/runtime-batch@0.1.0-next.13
  - @boardgame-studio/runtime-headless@0.1.0-next.13
  - @boardgame-studio/runtime-local@0.1.0-next.13
  - @boardgame-studio/sdk@0.1.0-next.13
  - @boardgame-studio/studio-project@0.1.0-next.13
  - @boardgame-studio/studio-protocol@0.1.0-next.13

## 0.1.0-next.12

### Patch Changes

- [#111](https://github.com/boardgame-studio/core/pull/111) [`5334609`](https://github.com/boardgame-studio/core/commit/5334609ca852d6fb5eed4ffe7769f0c19224b170) Thanks [@maleksandar](https://github.com/maleksandar)! - A sandbox can play whole matches of an experiment in one call: `playInSandbox`, checked with `checkMatches`. A host records a match that it had to stop with `stoppedMatch`.
- Updated dependencies [[`5334609`](https://github.com/boardgame-studio/core/commit/5334609ca852d6fb5eed4ffe7769f0c19224b170)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.12
  - @boardgame-studio/core-engine@0.1.0-next.12
  - @boardgame-studio/renderer-protocol@0.1.0-next.12
  - @boardgame-studio/runtime-headless@0.1.0-next.12
  - @boardgame-studio/runtime-local@0.1.0-next.12
  - @boardgame-studio/sdk@0.1.0-next.12
  - @boardgame-studio/studio-project@0.1.0-next.12
  - @boardgame-studio/studio-protocol@0.1.0-next.12

## 0.1.0-next.11

### Patch Changes

- Updated dependencies [[`7be6454`](https://github.com/boardgame-studio/core/commit/7be6454db478cdce899066bc4d82bd60ca593af0)]:
  - @boardgame-studio/sdk@0.1.0-next.11
  - @boardgame-studio/runtime-batch@0.1.0-next.11
  - @boardgame-studio/core-engine@0.1.0-next.11
  - @boardgame-studio/renderer-protocol@0.1.0-next.11
  - @boardgame-studio/runtime-headless@0.1.0-next.11
  - @boardgame-studio/runtime-local@0.1.0-next.11
  - @boardgame-studio/studio-project@0.1.0-next.11
  - @boardgame-studio/studio-protocol@0.1.0-next.11

## 0.1.0-next.10

### Patch Changes

- [#98](https://github.com/boardgame-studio/core/pull/98) [`2c371e5`](https://github.com/boardgame-studio/core/commit/2c371e58eef54d20904043ce883980f7bd5b8315) Thanks [@maleksandar](https://github.com/maleksandar)! - Simulations can run in several workers. A match that hangs, stalls, crashes or needs too much memory is stopped and recorded with its seed, and the others go on. A run reports its progress and can be cancelled. `runBatch` has `onTurn`, which says how far a match is.

- [#106](https://github.com/boardgame-studio/core/pull/106) [`e66fb68`](https://github.com/boardgame-studio/core/commit/e66fb68a778d37b4c0dcadb0b7acf25556d3906b) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs simulate` builds a game, lets its bots play many matches, and writes a report with charts. It can run the experiment of a report again. An optional `analytics.json` in the game folder chooses which numbers a report shows, in what order and with which charts. `combineReports`, `createView` and `drawChart` do the same for the reports of real matches.

- [#100](https://github.com/boardgame-studio/core/pull/100) [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf) Thanks [@maleksandar](https://github.com/maleksandar)! - Every match can get a report: how it ended, winners, scores, turns, actions, choices, and how long people thought. `createMatchReport` makes it from a saved match, so real and simulated matches give the same one. A game lists what else to track with `defineMetrics`, in the module that `metrics` in `game.json` names. A batch of matches becomes a simulation report, which can be shown as one HTML page with charts.
- Updated dependencies [[`2c371e5`](https://github.com/boardgame-studio/core/commit/2c371e58eef54d20904043ce883980f7bd5b8315), [`b46b5f0`](https://github.com/boardgame-studio/core/commit/b46b5f096ee0ae7668e78875c38dfc0137655cf7), [`e66fb68`](https://github.com/boardgame-studio/core/commit/e66fb68a778d37b4c0dcadb0b7acf25556d3906b), [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf)]:
  - @boardgame-studio/runtime-batch@0.1.0-next.10
  - @boardgame-studio/runtime-headless@0.1.0-next.10
  - @boardgame-studio/sdk@0.1.0-next.10
  - @boardgame-studio/core-engine@0.1.0-next.10
  - @boardgame-studio/renderer-protocol@0.1.0-next.10
  - @boardgame-studio/runtime-local@0.1.0-next.10
  - @boardgame-studio/studio-project@0.1.0-next.10
  - @boardgame-studio/studio-protocol@0.1.0-next.10

## 0.1.0-next.9

### Patch Changes

- [#94](https://github.com/boardgame-studio/core/pull/94) [`f4e4ace`](https://github.com/boardgame-studio/core/commit/f4e4ace6da52d20adb22579f059bc60ca9631846) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build` writes `.bgs/build-source.json` beside the bundle: the hash of each source file that it used. A host can tell from it whether a build is out of date.
- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.9
  - @boardgame-studio/runtime-headless@0.1.0-next.9
  - @boardgame-studio/runtime-local@0.1.0-next.9
  - @boardgame-studio/sdk@0.1.0-next.9
  - @boardgame-studio/studio-project@0.1.0-next.9
  - @boardgame-studio/studio-protocol@0.1.0-next.9

## 0.1.0-next.8

### Patch Changes

- [#89](https://github.com/boardgame-studio/core/pull/89) [`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63) Thanks [@maleksandar](https://github.com/maleksandar)! - A computer player is now a **bot** everywhere, because "agent" means an AI model to most people. To move a game:

  - In `game.json`, set `"manifestVersion"` to 3 and rename `"agents"` to `"bots"`. Versions 1 and 2 still open, with a notice.
  - Make the default export of that module a list from the new `defineBots`, with an `id`, a `name` and an optional `description` for each bot. A module without the list still offers its exports.
  - Rename `PlayerAgent` to `Bot`, `AnyAgent` to `AnyBot`, `randomAgent` to `randomBot`, `isAgent` to `isBot`, `createSearchAgent` to `createSearchBot`, and `findAgents` to `findBots`, which now gives entries with the bot in `bot`.
  - Hosts rename the options `agents`, `agentDelay` and `agentTimeLimit` to `bots`, `botDelay` and `botTimeLimit`.

  Bundles have version 2 with `bots`, and hosts still run version 1. The sandbox contract has version 2 with `bots`, `botMoves` and `maxBotMoves`, and a provider has a new `describe`, which gives the bots and the options of a game to a host that never runs the game's code. `createOptionForm` is now in `studio-protocol`. Saved matches and settings from before are still read.

- Updated dependencies [[`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63)]:
  - @boardgame-studio/sdk@0.1.0-next.8
  - @boardgame-studio/runtime-headless@0.1.0-next.8
  - @boardgame-studio/runtime-local@0.1.0-next.8
  - @boardgame-studio/studio-protocol@0.1.0-next.8
  - @boardgame-studio/studio-project@0.1.0-next.8
  - @boardgame-studio/renderer-protocol@0.1.0-next.8

## 0.1.0-next.7

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.7
  - @boardgame-studio/runtime-headless@0.1.0-next.7
  - @boardgame-studio/runtime-local@0.1.0-next.7
  - @boardgame-studio/sdk@0.1.0-next.7
  - @boardgame-studio/studio-project@0.1.0-next.7
  - @boardgame-studio/studio-protocol@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- [#83](https://github.com/boardgame-studio/core/pull/83) [`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6) Thanks [@maleksandar](https://github.com/maleksandar)! - The bundle manifest may list `agentNames`, the export names of the agents in `agents.js`, and `bgs build` writes them, so that a host can offer the computer players without running the game's code. Bundles without the field still load. A host must read this version before it receives such bundles, because older readers refuse unknown fields.
- Updated dependencies [[`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6)]:
  - @boardgame-studio/sdk@0.1.0-next.6
  - @boardgame-studio/renderer-protocol@0.1.0-next.6
  - @boardgame-studio/runtime-headless@0.1.0-next.6
  - @boardgame-studio/runtime-local@0.1.0-next.6
  - @boardgame-studio/studio-project@0.1.0-next.6
  - @boardgame-studio/studio-protocol@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.5
  - @boardgame-studio/runtime-headless@0.1.0-next.5
  - @boardgame-studio/runtime-local@0.1.0-next.5
  - @boardgame-studio/sdk@0.1.0-next.5
  - @boardgame-studio/studio-project@0.1.0-next.5
  - @boardgame-studio/studio-protocol@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.4
  - @boardgame-studio/runtime-headless@0.1.0-next.4
  - @boardgame-studio/runtime-local@0.1.0-next.4
  - @boardgame-studio/sdk@0.1.0-next.4
  - @boardgame-studio/studio-project@0.1.0-next.4
  - @boardgame-studio/studio-protocol@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- [#68](https://github.com/boardgame-studio/core/pull/68) [`28dfe09`](https://github.com/boardgame-studio/core/commit/28dfe09fbe3b7fd630b9b3474491db87d937fbce) Thanks [@maleksandar](https://github.com/maleksandar)! - A game that links the core's packages from a local checkout gets one copy of each peer dependency, such as `pixi.js`, in its builds and in the Studio.
- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.3
  - @boardgame-studio/runtime-headless@0.1.0-next.3
  - @boardgame-studio/runtime-local@0.1.0-next.3
  - @boardgame-studio/sdk@0.1.0-next.3
  - @boardgame-studio/studio-project@0.1.0-next.3
  - @boardgame-studio/studio-protocol@0.1.0-next.3

## 0.1.0-next.2

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.2
  - @boardgame-studio/runtime-headless@0.1.0-next.2
  - @boardgame-studio/runtime-local@0.1.0-next.2
  - @boardgame-studio/sdk@0.1.0-next.2
  - @boardgame-studio/studio-project@0.1.0-next.2
  - @boardgame-studio/studio-protocol@0.1.0-next.2

## 0.1.0-next.1

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.1
  - @boardgame-studio/runtime-headless@0.1.0-next.1
  - @boardgame-studio/runtime-local@0.1.0-next.1
  - @boardgame-studio/sdk@0.1.0-next.1
  - @boardgame-studio/studio-project@0.1.0-next.1
  - @boardgame-studio/studio-protocol@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [[`5a2e817`](https://github.com/boardgame-studio/core/commit/5a2e817423d08c6bd3deff4252b099639a9e577c)]:
  - @boardgame-studio/sdk@0.1.0-next.0
  - @boardgame-studio/renderer-protocol@0.1.0-next.0
  - @boardgame-studio/runtime-headless@0.1.0-next.0
  - @boardgame-studio/runtime-local@0.1.0-next.0
  - @boardgame-studio/studio-project@0.1.0-next.0
  - @boardgame-studio/studio-protocol@0.1.0-next.0
