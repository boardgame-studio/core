# Reports

Designers learn about a game from matches of people and from simulations. Both must be easy to put side by side.

- **One report for each match, real or simulated.** `createMatchReport` of the engine takes the game and a saved match, plays it again, and measures it. Every host calls it when a match ends, breaks or is left.
- **A report can be made again.** When a game starts to track something new, matches that are still stored can get it. A match that broke is measured up to its last good command. A replay that goes another way fails with `REPLAY_DIFFERS`, and shows rules that are not deterministic.
- **The game says what to track.** `core/src/metrics` has a list from `defineMetrics`. It is code, because only code can read the state of any game, and it is not part of the game definition, so the rules stay free of it.
- **Charts are settings, and not code.** `analytics.json` says which numbers to show, in what order and how. A page can read it outside of a sandbox, and a change needs no new build. Without it, everything is shown with sensible charts. The Studio, the page of `bgs simulate` and the platform draw the same view.
- **One match at each move.** The tab Analysis of a replay uses the same metrics, with `analyzeSteps` of the engine. It runs where the rules run: in the page of the game, or in a sandbox with `analyzeInSandbox`. Nothing measures a running match, because that would cost time after each move.
- **A metric that breaks** stops the build. In a real match it is left out and listed, and the rest of the report stays.
- **A report has seats, and never says who the people are.** It can have values from hidden information, so it is only for the owner of the game.
- **Words come from a fixed list,** so nothing that a player typed gets into a report.

[GAME_SDK.md](../GAME_SDK.md) explains how to write metrics.
