# 21. One report for each match, real or simulated

- Status: Accepted
- Date: 2026-12-23
- Builds on: [ADR 2](0002-determinism.md), [ADR 4](0004-player-privacy.md), [ADR 13](0013-game-bundle.md), [ADR 16](0016-compatibility.md)

## Context

Designers learn about a game from matches of people and from simulations. The two kept different things. The platform kept the times and the errors of real matches, but not who won. Simulations kept wins and actions, in a format of their own. Nobody could put them side by side, and neither knew anything about gold, rounds or whatever matters in one game.

## Decision

### A report is made from the saved match

`createMatchReport` in the engine takes the game and a saved match, plays it again, and measures it. Every host calls it at the same moment: when a match ends, breaks, or is left.

- Real and simulated matches give the same report, because one function makes both.
- A match that broke is measured up to its last good command, and the report says why it broke.
- A report can be made again later. When a game starts to track something new, matches that are still stored can get it.
- A replay that goes another way shows rules that are not deterministic. That is a failure with the code `REPLAY_DIFFERS`.

It costs about as much time as playing the match with random moves. Hearts with 600 commands takes about 25 ms.

### What is in it

| Always                                                           | Only when the host measured it     |
| ---------------------------------------------------------------- | ---------------------------------- |
| How it ended, winners, scores, failure                           | How long the match took            |
| Commands, turns, time limits that ran out                        | How long a person thought, by move |
| Actions, events and legal choices, by seat and part of the match |                                    |
| Which seats were bots, and which bot                             |                                    |
| The metrics of the game, and the versions of the game and engine |                                    |

A report has seats and never says who the people are. A host that knows can keep that beside it.

### The game says what to track

`metrics` in `game.json` names a module with a list from `defineMetrics`, by default in `core/src/metrics/index.ts`. Each metric reads the state or the events and returns a number, yes or no, or one of a fixed list of words, for the match or for each player. Numbers can be followed through the match.

It is code, as only code can read the state of any game. It is not part of the game definition: it has no effect on a match, and the rules stay free of it. In a bundle it is `metrics.js`, a module of its own. `bgs build` measures a match with it, so a broken metric stops the build. In a real match, a metric that breaks is left out and listed, and the rest of the report stays.

### How reports are combined and shown is not in the game's code

Which numbers to show, in what order and with which chart, is in `analytics.json`. It holds settings and no code, so a page can read it outside the sandbox, and changing it needs no new release. Without the file, everything is shown with sensible charts. The view is plain data too (`createView`), so the page of `bgs simulate`, the Studio and the platform can draw the same charts in their own way.

## Consequences

- Reports of real matches can hold values from hidden information, such as cards in a hand, when the designer tracks them. A report belongs to the owner of the game only. Players never get one.
- Words come from a fixed list and never from free text, so nothing that a player typed can get into a report.
- The match report has its own versioned format (ADR 16). The simulation report is made of match reports, and keeps a short row for each.
- An older host refuses a bundle with `metrics`. Games without metrics are not affected.
