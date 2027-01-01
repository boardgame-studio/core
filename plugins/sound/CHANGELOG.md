# @boardgame-studio/plugin-sound

## 0.1.0-next.59

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.59

## 0.1.0-next.58

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.58

## 0.1.0-next.57

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.57

## 0.1.0-next.56

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.56

## 0.1.0-next.55

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.55

## 0.1.0-next.54

### Patch Changes

- [#273](https://github.com/boardgame-studio/core/pull/273) [`bdb6b23`](https://github.com/boardgame-studio/core/commit/bdb6b23406f252bea38e85cc1e8263e8c3f98f7c) Thanks [@maleksandar](https://github.com/maleksandar)! - A match has a button for full screen, with a small tongue at the top that shows the bar again. The preview has the screens of popular devices, aspect ratios and any size (`useScreen`, `placeScreen`), instead of `SCREENS` and `getScale`. The keys of shortcuts show while `showKeys` says so, and not on hover. Lists of matches and reports can select several and delete them (`ui/selection`, `ui/select-box`), and `onDelete` of `Analytics` gets `matchIds`. `bgs simulate --build <version>` plays a build that is there, and `GET builds/<version>` says who can play it. The game page loads the renderer before the first match, and `ready` of a sound settles when the music plays, so that a renderer can wait with a large scene.
- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.54

## 0.1.0-next.53

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.53

## 0.1.0-next.52

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.52

## 0.1.0-next.51

### Minor Changes

- [#264](https://github.com/boardgame-studio/core/pull/264) [`d2774d5`](https://github.com/boardgame-studio/core/commit/d2774d5334ea47cbef39011e62a81168992031b3) Thanks [@maleksandar](https://github.com/maleksandar)! - `ambience` of `createSound` plays a sound of the place, such as the sea, beside the music. `createSea` of the PlayCanvas plugin is open water with foam at its coasts.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.51

## 0.1.0-next.50

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.50

## 0.1.0-next.49

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.49

## 0.1.0-next.48

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.48

## 0.1.0-next.47

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.47

## 0.1.0-next.46

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.46

## 0.1.0-next.45

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.45

## 0.1.0-next.44

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.44

## 0.1.0-next.43

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.43

## 0.1.0-next.42

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.42

## 0.1.0-next.41

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.41

## 0.1.0-next.40

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.40

## 0.1.0-next.39

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.39

## 0.1.0-next.38

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.38

## 0.1.0-next.37

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.37

## 0.1.0-next.36

### Minor Changes

- [#204](https://github.com/boardgame-studio/core/pull/204) [`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9) Thanks [@maleksandar](https://github.com/maleksandar)! - A plugin that plays the sound effects and the music of a game in every kind of client. A plugin can have the level `audio`. `bgs build` names assets of more than 5 MB.

- [#206](https://github.com/boardgame-studio/core/pull/206) [`57c0ba2`](https://github.com/boardgame-studio/core/commit/57c0ba2428d7da57cb895125e0e7ebbacf417d71) Thanks [@maleksandar](https://github.com/maleksandar)! - Ready sounds for cards, dice, chips and pieces, by Kenney (CC0). `plugin-sound` skips the silence at the beginning of a recording.

### Patch Changes

- Updated dependencies [[`0ade1bd`](https://github.com/boardgame-studio/core/commit/0ade1bd8b9b640ecc0eab1f32c8acb45db317d00)]:
  - @boardgame-studio/renderer-protocol@0.1.0-next.36
