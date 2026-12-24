---
'@boardgame-studio/sdk': patch
'@boardgame-studio/studio-cli': patch
---

`bgs build` says when a change needs a major version: other players, another version of the rules, or options with which settings from before do not work. Below 1.0.0 a minor version is enough. `findBreakingChanges`, `mayBreak` and `nextBreakingVersion` of the SDK have the rules, for hosts. A build that fails no longer leaves half a bundle, which stopped the next build.
