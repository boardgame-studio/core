---
'@boardgame-studio/sdk': patch
'@boardgame-studio/studio-cli': patch
---

The bundle manifest may list `agentNames`, the export names of the agents in `agents.js`, and `bgs build` writes them, so that a host can offer the computer players without running the game's code. Bundles without the field still load. A host must read this version before it receives such bundles, because older readers refuse unknown fields.
