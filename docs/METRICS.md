# Metrics and simulations

What a match measures, how bots play many of them, and what the charts show.

## Metrics

Every match gets a report when it ends, breaks or is left, whether people play it or a simulation. It always has the winners, scores, turns, actions and choices. Metrics add what only your game knows, such as rounds or resources. They are a list in a module of their own, which `metrics` in `game.json` names:

```js
// core/src/metrics/index.ts
import { defineMetrics } from '@boardgame-studio/sdk';

export default defineMetrics([
  {
    id: 'rounds',
    name: 'Rounds',
    description: 'The number of rounds in the match.',
    measure: ({ state }) => state.round,
  },
  {
    id: 'gold',
    name: 'Gold',
    description: 'The gold that a player has.',
    perPlayer: true,
    best: 'highest',
    timeline: true,
    measure: ({ state }, playerId) => state.gold[playerId],
  },
  {
    id: 'won-by',
    name: 'Won by',
    description: 'How the winner won.',
    kind: 'word',
    words: ['points', 'crowns'],
    measure: ({ state }) => state.reason,
  },
]);
```

- In TypeScript, write `defineMetrics<State, Event>([…])` with the types of your rules.
- `measure` gets the full state, all events so far, and the players. It returns `null` when there is nothing to measure. It must not change anything.
- `kind` is `number` unless you say otherwise. A `flag` is yes or no, and a `word` is one of `words`.
- `perPlayer` measures each player, so that a report can compare seats and bots.
- `timeline` also measures a number through the match, at 21 points from the start to the end. The analysis of a replay measures every metric at each move, so `measure` must also work in the middle of a match.
- `best` says which player is ahead: the one with the `highest` or the `lowest` number. With `timeline`, the report shows how often the leader wins.
- Raise `version` when you change what a metric means, so that nobody compares two different things.

`bgs build` measures a match, so a metric that breaks stops the build. In a real match, a metric that breaks is left out, and the rest of the report stays. Players never see a report, but you see values from hidden information if you track them. [decisions/reports.md](decisions/reports.md) explains the design.

## Simulations and their charts

`bgs simulate` builds the game, lets its bots play many matches, and writes a report to the folder of the version, such as `.bgs/0.3.0/simulations`. The Studio shows it with charts. With `--page`, there is also an HTML page of it, which needs no server and no internet.

```sh
bgs simulate --matches 5000 --bots easy,hard
bgs simulate --again "2026-12-23 17-05-09"
bgs simulate --build 0.2.0
```

- The bots move one seat on after each match, so that a strong seat does not look like a strong bot. `--no-rotate` keeps them where they are.
- `--again` runs the experiment of a report once more, and says whether every match went the same.
- `--build` plays a build that is there, instead of your files as they are now. So you can compare an earlier version with the same bots and seed.
- Ctrl+C stops the run and keeps the matches that are over. The command ends with the code 1 when a match failed.
- `--upload` also sends the report to the Simulation Lab of the platform, where only you see it. `bgs upload` sends an earlier one. [Upload builds and results](CLI.md#upload-builds-and-results) says how to set it up.

An optional `analytics.json` in the folder of the game chooses what a report shows:

```json
{
  "version": 1,
  "sections": [
    {
      "title": "Does gold win?",
      "show": [
        { "metric": "game.gold", "chart": "leader", "title": "The richest player wins" },
        { "metric": "game.gold", "chart": "timeline", "by": "bot" },
        "turns"
      ]
    }
  ],
  "hide": ["forced"]
}
```

- `show` has the ID of a metric for all its usual charts, or an object for one of them, with your own `title` and `description` if you like. The metrics of your game start with `game.`.
- `by` is `all`, `seat` or `bot`.
- What no section names comes after them. `hide` leaves out a metric, and `"others": false` leaves out all of them.

| Metric                        | Charts                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `win-rate`                    | `bars`, `grid`, `timeline`                                                                                 |
| `endings`                     | `bars`                                                                                                     |
| `turns`, `commands`, `margin` | `histogram`                                                                                                |
| `score`, `forced`             | `spread`, `histogram`                                                                                      |
| `choices`                     | `timeline`, `spread`, `histogram`                                                                          |
| `actions`                     | `bars`, `timeline`, `winners`                                                                              |
| `events`                      | `table`                                                                                                    |
| A number of the game          | `histogram`, for each player also `spread`, with `timeline` also `timeline`, and with `best` also `leader` |
| A flag or a word of the game  | `bars`, and for each player also `winners`                                                                 |

It holds settings only, so a change to it needs no new release. `bgs build` checks it. An older build can lack a metric that it names: its report leaves that out, and says so.
