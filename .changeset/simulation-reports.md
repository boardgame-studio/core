---
'@boardgame-studio/sdk': patch
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
---

A batch of matches becomes a report: wins by seat and by bot with their uncertainty, the length of matches, scores, choices, and how actions are used through the match. A game can add its own numbers as `metrics` in its definition. The report has a versioned and checked format, and can be shown as one HTML page with charts.
