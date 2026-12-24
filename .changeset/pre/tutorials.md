---
'@boardgame-studio/sdk': patch
'@boardgame-studio/core-engine': patch
'@boardgame-studio/core-testkit': patch
'@boardgame-studio/renderer-protocol': patch
'@boardgame-studio/studio-project': patch
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/studio-cli': patch
---

A game can have a tutorial: `core/src/tutorial/index.ts` with the steps from `defineTutorial`. It teaches in a real match, where the player gets one short text and only the moves that fit it. The Studio shows a "Learn to play" button, `bgs build` puts the tutorial into the bundle, and `checkTutorial` of the test kit plays it to find steps that do not work. Clients need no change, and can show the lesson themselves with `showsLessons`.
