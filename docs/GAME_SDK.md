# Game SDK

This guide explains how to write the rules of a game with `@boardgame-studio/sdk`. It builds Tic-tac-toe step by step. The complete version is in [`games/tic-tac-toe`](../games/tic-tac-toe/core/src/rules/index.ts).

To start your own game, copy the [template](../templates/game/README.md).

## The idea

A game is a set of functions without side effects. The State Engine calls them, and your code never calls the engine.

1. `setup` creates the first **state**.
2. A player sends a **command**, such as "place a mark in cell 4".
3. `transition` returns a new state and the **events** that happened, or a **rule error**.
4. `getPlayerView` and `getPlayerEvent` decide what each player may see.
5. `getGameResult` says whether the match is over.

Your rules know nothing about the screen, the network, or the clock.

## State

The state holds everything that the rules need to continue the match.

```ts
import {
  accept,
  defineGame,
  noOptions,
  reject,
  z,
  type CommandContext,
  type GameResult,
  type GameTimer,
  type NoOptions,
  type PlayerId,
  type SetupContext,
  type TransitionResult,
} from '@boardgame-studio/sdk';

interface State {
  readonly players: readonly PlayerId[];
  /** Nine cells. A cell holds the player who took it. */
  readonly board: readonly (PlayerId | null)[];
}

function setup({ players }: SetupContext<NoOptions>): State {
  return { players, board: Array<null>(9).fill(null) };
}
```

State must be plain JSON data: `null`, booleans, finite numbers, strings, arrays, and plain objects. `isJsonValue` checks this, which is useful in a test.

`players` contains opaque IDs in seat order. Do not read a meaning into them.

## Commands

A command is a player's decision. Describe its shape with a [Zod](https://zod.dev) schema, which the SDK exports as `z`.

```ts
const commandSchema = z.object({
  type: z.literal('PLACE_MARK'),
  cell: z.int().min(0).max(8),
});
type Command = z.infer<typeof commandSchema>;
```

- Name commands in the imperative: `PLACE_MARK`, `PLAY_CARD`.
- For several commands, use `z.discriminatedUnion('type', [...])`.
- A command never contains `playerId`. The acting player comes from the context, so nobody can act for someone else.
- The schema must not transform values.

## Active players

`getActivePlayers` returns the players who may act now.

```ts
function getActivePlayers(state: State): readonly PlayerId[] {
  if (getGameResult(state) !== null) return [];
  const turn = state.board.filter((owner) => owner !== null).length;
  return state.players.slice(turn % 2, (turn % 2) + 1);
}
```

Return several players when they choose at the same time, as in the passing phase of Hearts. Every player may see this list.

## Transitions, events, and errors

The engine checks the command's shape and the active player before it calls `transition`. Your code checks only the rules of the game.

```ts
interface MarkPlaced {
  readonly type: 'MARK_PLACED';
  readonly playerId: PlayerId;
  readonly cell: number;
}

function transition(
  state: State,
  { cell }: Command,
  { playerId }: CommandContext,
): TransitionResult<State, MarkPlaced> {
  if (state.board[cell] !== null) return reject('CELL_OCCUPIED', 'This cell is already taken.');
  return accept({ ...state, board: state.board.with(cell, playerId) }, [
    { type: 'MARK_PLACED', playerId, cell },
  ]);
}
```

- **Return a new state.** Never change the state that you received.
- **Events say what happened**, in the past tense. They do not mention positions on the screen, colors, or animations.
- **Use `reject` for an illegal move.** The code is for programs and stays the same. The message is for people. Neither may reveal a secret.
- **Throw only for a bug**, never for an illegal move.

One command can have several results. In Hearts, the last card of a round finishes the trick, scores the round, and deals new cards. Return one event for each result, in order. Also keep in the view what players must still see, such as the last trick, because a player who opens the match later receives no earlier events.

## Player views

`getPlayerView` returns what one player may know. Everything in the view reaches that player's browser, where they can inspect it.

```ts
interface View {
  readonly board: State['board'];
  readonly activePlayer: PlayerId | null;
}

function getPlayerView(state: State): View {
  return { board: state.board, activePlayer: getActivePlayers(state)[0] ?? null };
}

function getPlayerEvent(event: MarkPlaced): MarkPlaced {
  return event;
}
```

Tic-tac-toe has no secrets, so both functions are simple. A game with hidden cards must filter the events too:

```ts
interface CardDrawn {
  readonly type: 'CARD_DRAWN';
  readonly playerId: PlayerId;
  /** `null` when the player may not know the card. */
  readonly card: string | null;
}

function getCardEvent(event: CardDrawn, playerId: PlayerId): CardDrawn {
  return event.playerId === playerId ? event : { ...event, card: null };
}
```

Return `null` instead of an event when the player must not learn that it happened. `viewHands` hides the cards of other players in a view.

### Spectators

A game can let people watch a match without a seat. Its `spectators` say what they see, and it must be only what **every** player knows. In a game without secrets that is what the players see:

```ts
const spectators = { getView: getPlayerView, getEvent: getPlayerEvent };
```

When `getPlayerView` uses the player only to show their own cards, call it with `SPECTATOR_ID`, which is never the ID of a player:

```js
spectators: {
  getView: (state) => getPlayerView(state, SPECTATOR_ID),
  getEvent: (event) => getPlayerEvent(event, SPECTATOR_ID),
},
```

This is not enough when a view looks up the player's seat, such as "the cards that my neighbour passed to me". Give the spectator an empty value there. `checkGame` knows the `secrets` of each player, and checks that a spectator sees none of them.

A client gets `SPECTATOR_ID` as the `playerId` of the update, and no actions. So texts such as "Your turn" are right by themselves. The client chooses the side from which it draws the table, usually that of the first player. "Show as" in the Studio has the spectator too.

Without `spectators`, nobody can watch a match of the game.

## Available actions

`getAvailableActions` is optional. Computer players, simulations, and the interface use it to find legal moves.

```ts
function getAvailableActions(view: View, playerId: PlayerId): readonly Command[] {
  if (view.activePlayer !== playerId) return [];
  return view.board.flatMap((owner, cell) =>
    owner === null ? [{ type: 'PLACE_MARK', cell }] : [],
  );
}
```

It receives the view and not the state, so it cannot reveal a secret. The view must therefore contain everything that the player needs to choose.

### Taking a move back

With `canTakeBack`, a player can take back their own last command, one after the other. Say yes only to a command that told them nothing new: no card was drawn, and nothing hidden was shown. Say no to the command that ends a turn, so that the player decides there.

```js
canTakeBack: ({ command }) => command.type === 'SAIL' || command.type === 'TRADE',
```

The engine does the rest. The `actions` of an update have `TAKE_BACK` when it is possible, and the client sends it like any other command, for example from a button **Undo**. The rules never see it, and bots do not get it. It stops at a command of another player, at a timeout, and at the end of the match. A replay shows only the moves that count.

## Results

`getGameResult` returns `null` while the match continues.

```ts
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

function getGameResult({ board }: State): GameResult | null {
  for (const [a, b, c] of LINES) {
    const owner = board[a];
    if (owner && owner === board[b] && owner === board[c]) return { winners: [owner] };
  }
  return board.includes(null) ? null : { winners: [] };
}
```

`winners` contains one player, several players who share the win, or nobody after a draw. `resultFromScores` creates a result with a ranking from the players' points.

## The definition

`defineGame` puts the parts together. A project exports it as the default export of its rules.

```ts
export default defineGame({
  id: 'tic-tac-toe',
  version: 1,
  players: { min: 2, max: 2 },
  optionsSchema: noOptions,
  commandSchema,
  setup,
  getActivePlayers,
  transition,
  getPlayerView,
  getPlayerEvent,
  getAvailableActions,
  getGameResult,
});
```

Annotate the return type of every function, as in the examples. Otherwise TypeScript treats `'PLACE_MARK'` as any `string` and reports an error.

Increase `version` when the same seed and commands could produce a different match. A change to a text or a picture does not count.

### Options

A game with options describes them with a schema and receives them in `setup`.

```ts
const optionsSchema = z.object({
  target: z.int().min(10).max(1000).default(100),
});

function setupWithTarget({ options }: SetupContext<z.infer<typeof optionsSchema>>) {
  return { target: options.target };
}
```

The Studio shows a form for options of these kinds: numbers, texts, switches, and choices from a list. `.meta({ title })` gives an option a name that people read, and `.describe()` a short explanation under it. A union of literals with titles becomes a list with readable names:

```ts
const boardOption = z
  .union([
    z.literal('park').meta({ title: 'City park' }),
    z.literal('attic').meta({ title: 'Old attic' }),
  ])
  .default('park')
  .meta({ title: 'Board' });
```

Other options, such as lists or objects, get an editor for JSON.

A computer player is a **bot**. It implements `Bot`: it receives the view, the available actions, and its own random numbers, and returns a command. `randomBot` picks any listed command. Every game with `getAvailableActions` offers it as `Random`, after its own bots, unless it lists a random bot itself.

`defineBots` lists the bots that a game offers. The list is the default export of the module under `bots` in `game.json`, and every host shows it in this order when a person chooses who plays:

```js
import { defineBots } from '@boardgame-studio/sdk';

export default defineBots([
  { id: 'easy', name: 'Easy', bot: easy },
  { id: 'hard', name: 'Hard', description: 'Looks further ahead, and takes longer.', bot: hard },
]);
```

The `id` names the bot in settings and saved matches, so keep it when you change the `name`.

A computer player has 5 seconds for one move in the Studio and in `bgs play`. The choice it receives names the limit as `timeLimit`, so a bot that searches can stop in time. A bot that needs more sets its own `timeLimit`, in milliseconds. When a bot goes over its limit, the host plays a random listed command for it, and the Studio shows a notice. A game without `getAvailableActions` stops with an error instead. In the Studio, bots think in a worker, so the page stays responsive and a search over the limit is stopped. Their views, commands and results must be plain data. In `bgs play`, the bots run in the same thread, so a bot that never returns cannot be stopped there, and a late answer still counts.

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

## A tutorial

A tutorial teaches the game in a real match. The player sits in the first seat, reads one short text at a time, and makes the move that goes with it. It is a list of steps in a module of its own, `core/src/tutorial/index.ts`:

```js
import { defineTutorial } from '@boardgame-studio/sdk';
import game from '../rules/index.js';

export default defineTutorial(game, {
  steps: [
    {
      title: 'The middle',
      text: 'Four lines go through the middle. Take it.',
      allow: ({ cell }) => cell === 4,
    },
    { title: 'On your own', text: 'Three in a row win. Play the match to its end.' },
  ],
  others: ({ step, view }) =>
    step === 2 && view.board[1] === null ? { type: 'PLACE_MARK', cell: 1 } : null,
  end: { title: 'Well done', text: 'You know the game now.' },
});
```

- `allow` says which moves fit the step. The player gets only those of `getAvailableActions`, and the match refuses the others. Without `allow`, every legal move is fine.
- A step lasts for one move of the player, or for as many as `moves` says. The last step lasts until the end of the match. A text appears when it is the turn of the player, so it can say what the others have just done.
- `others` gives the move that another player must make, or `null` when their bot chooses.
- `setup` prepares the start, such as the cards of each hand. It gets what the `setup` of the game gets, and returns a state. `options` and `players` choose a short match for few players.
- `hints` are for a client that shows the lesson itself ([CLIENTS.md](CLIENTS.md#in-a-tutorial)).

The rules stay as they are, and know nothing about the tutorial. When no legal move fits a step, the player gets all of them, so nobody is ever stuck. A test finds that mistake:

```js
import { checkTutorial } from '@boardgame-studio/core-testkit';

it('teaches the game', () => {
  const [match = []] = checkTutorial(game, tutorial);
  expect(match[0]?.after.board[4]).toBe('ana');
});
```

`checkTutorial` plays the tutorial several times. It fails when no legal move fits a step, when `others` asks for a move that is not legal, or when the match ends before the last step. It returns the moves of each match, with what the player saw before and after, so a test can check what a text promises. `bgs build` also plays the tutorial once.

A good tutorial is short. Explain one rule in each step, just before the player needs it, and leave the last part of the match free. A full text of the rules belongs in a [guide](#rules-for-the-players).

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
- `--upload` also sends the report to the Simulation Lab of the platform, where only you see it. `bgs upload` sends an earlier one. [Upload builds and results](STUDIO.md#upload-builds-and-results) says how to set it up.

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

## Time limits

Rules never read a clock. A game with a time limit declares it, and the runtime measures the time.

```ts
interface TimedState {
  readonly turn: number;
}
interface TurnSkipped {
  readonly type: 'TURN_SKIPPED';
}

const timer: GameTimer<TimedState, TurnSkipped> = {
  getTimeLimit: (state) => ({ id: `turn-${state.turn}`, seconds: 60 }),
  onTimeout: (state) => accept({ turn: state.turn + 1 }, [{ type: 'TURN_SKIPPED' }]),
};
```

Pass it to `defineGame` as `timer`. The clock continues while the `id` stays the same, so a player can make several moves within one limit. It starts again when the `id` changes.

A timeout becomes a part of the match's history. A replay therefore gives the same result without waiting. Players cannot send a timeout.

## Randomness

`setup` and `transition` receive a random number generator in their context. The same seed always gives the same numbers.

```ts
function rollForAttack({ random }: CommandContext) {
  return {
    dice: random.rollDice(3),
    firstPlayer: random.pick(['ana', 'boris']),
    deck: random.shuffle(['2C', '3C', '4C']),
    damage: random.integer(1, 10),
    loot: random.pickWeighted([
      { item: 'wood', weight: 3 },
      { item: 'gold', weight: 1 },
    ]),
  };
}
```

Do not store the generator in the state. The engine saves and restores it for you. In tests, create one with `createRandom('any text')`.

## Determinism

The same version, players, options, seed, and commands must always produce the same match. Replays, undo, and simulations depend on it. [decisions/rules.md](decisions/rules.md) explains the rules in full.

| Do not use                                | Use instead                            |
| ----------------------------------------- | -------------------------------------- |
| `Math.random()`, `crypto`                 | `context.random`                       |
| `Date`, `performance`                     | `timer`, as described above            |
| `localeCompare`, `toLocaleString`, `Intl` | `<` and `>`, or a fixed order          |
| Variables that change outside a function  | The state                              |
| Network requests and files                | Options, or data in the game's modules |

## Common mistakes

| Mistake                                               | What happens                                       |
| ----------------------------------------------------- | -------------------------------------------------- |
| Changing the received state, for example with `push`  | Undo and replay give wrong results                 |
| A `Map`, `Set`, `Date`, or class instance in state    | The match cannot be saved                          |
| `undefined` in state                                  | The value disappears when the match is saved       |
| A secret in a view, with a plan to hide it on screen  | Players can read it in their browser               |
| Filtering the view but not the events                 | An event reveals the hidden card                   |
| A card ID that stays visible while the card is hidden | Players can follow the card and learn what it is   |
| Comparing cards that are objects with `===`           | It is never equal after a save, so use text or IDs |

## Optional helpers

All helpers are pure functions on plain data. Use only those that fit your game.

| Topic     | Helpers                                                                       |
| --------- | ----------------------------------------------------------------------------- |
| Turns     | `createTurnOrder`, `nextTurn`, `reverseTurns`, `startRound`, `getPlayerAfter` |
| Phases    | `startPhase`, `finishPhaseFor`, `isPhaseFinished`                             |
| Cards     | `dealCards`, `drawCards`, `removeCards`, `viewHands`                          |
| Grids     | `createGrid`, `getCell`, `setCell`, `isInsideGrid`, `getLines`                |
| Resources | `addResources`, `removeResources`                                             |
| Scores    | `createScores`, `addScore`, `resultFromScores`                                |

A deck of playing cards is in the plugin `@boardgame-studio/plugin-playing-cards`. The [plugin guide](PLUGINS.md) explains how to use it.

## Rules for the players

The players need the rules and often a short player aid. Write them in Markdown in `docs/guides`, such as `docs/guides/rules.md` and `docs/guides/aid.md`. The first heading of a file is its title. `rules.md` comes first, and the others follow by name. Other files in `docs` stay yours. To choose the titles or the order, list them in `game.json`:

```json
"guides": [
  { "title": "Rules", "file": "docs/guides/rules.md" },
  { "title": "Player aid", "file": "docs/guides/aid.md" }
]
```

- The Studio shows a button for each guide. It opens the guide in a drawer next to the table. On a phone, the drawer covers the table and has a close button.
- Headings, paragraphs, lists, tables, bold, italic, code, and links to websites work. HTML stays text.
- An image shows an asset by its ID: `![Escort](cards/sky-1)` shows `assets/cards/sky-1.svg`. Images of plugins have their prefix, such as `playing-cards:card-back`.
- The Studio refuses a game whose guide file is missing or has no heading for its title.

## Testing

`@boardgame-studio/core-testkit` plays a match in a few lines. It works with every test runner.

```js
import { createTestMatch } from '@boardgame-studio/core-testkit';

createTestMatch(game)
  .play({ type: 'PLACE_MARK', cell: 0 }, { type: 'PLACE_MARK', cell: 4 })
  .expectActive('ana')
  .expectRefused('ana', { type: 'PLACE_MARK', cell: 4 }, 'CELL_OCCUPIED');
```

- `play` sends each command for the player whose turn it is, and `send` names the player.
- `expectState`, `expectView`, and `expectEvents` compare only the properties that you mention.
- `from` starts the match from a state of your choice, such as the last round.
- A failed check names the revision, the last command, and the seed.

Cover at least setup, legal moves, illegal moves, the end of the game, and what each player can see. The [Tic-tac-toe tests](../games/tic-tac-toe/core/test/rules.test.ts) are an example.

`playMatch` from `@boardgame-studio/runtime-headless` plays a complete match with computer players. `expectReplay` plays a saved match again and checks that it still ends in the same way.

`runBatch` from `@boardgame-studio/runtime-batch` plays many matches of one experiment, one after the other:

```js
import { runBatch } from '@boardgame-studio/runtime-batch';

const experiment = { seed: 'night-1', matches: 100, bots: ['Random', 'Random'] };
const records = [];
// A game with bots gives them as `findBots(botsModule)`.
for await (const record of runBatch({ game, bots: new Map() }, experiment)) {
  records.push(record);
}
```

- `bots` has one bot ID for each seat. `Random` is there for every game that lists its actions.
- With `rotateSeats`, each bot plays each seat in turn, so that a strong seat does not look like a strong bot. Use a number of matches that the number of seats divides.
- Every match has a seed of its own, made from the seed of the experiment. The same experiment always gives the same matches.
- A match that breaks is recorded with its `failure`, and the run goes on.
- `replayBatchMatch` plays one match again and returns its session. `save()` gives the replay, also for a broken match: it ends at the last command that worked.
- `createReport` turns the records into a report: a JSON object with the experiment, the versions, the summary, and a row for each match. `parseReport` checks a report from a file.

### Testing a client

[CLIENTS.md](CLIENTS.md) explains how to write a client. In short:

`@boardgame-studio/renderer-testkit` runs a client without the rest of the platform. The test sends the updates, and reads what the client shows and sends.

- `startRenderer` starts a client for the browser in an element of the page. `startTerminalRenderer` starts a client for the terminal: `type` types a line, and `output` holds what the client wrote.
- `update` sends an update and waits until the client reports it as shown. `nextCommand` waits for the next command, and `illegalCommands` keeps the commands that the update did not offer.
- `checkRenderer` and `checkTerminalRenderer` run the checks of the protocol: every update is reported as shown, and the client survives a refused command and a jump back. A client for the browser must also leave no elements behind, and show the same text for an update without its events.

`getPlayerUpdates` of the core testkit turns a saved match into the updates that one player's client gets, revision by revision. So a match that was saved in the Studio can become a test of a client:

```js
const updates = getPlayerUpdates(game, savedMatch, 'ana', { names: { ana: 'Ana' } });
await checkTerminalRenderer(renderer, updates);
```

Every game should also have this test. It plays many generated matches and checks that they end, that the rules agree with `getAvailableActions`, and that the game is deterministic:

```js
checkGame(game);
```

It accepts two kinds of rules that only you can know. `checkInvariants` and `checkPrivacy` also check them on their own.

```js
checkGame(game, {
  invariants: { 'there are always 52 cards': (state) => countCards(state) === 52 },
  // Texts that this player must not find in their view, events, errors, or actions.
  secrets: (state, playerId) => cardsOfOthers(state, playerId),
});
```

It finds only leaks of the secrets that you describe. For secrets that are not texts, use `changeSecrets`: it changes only hidden things, and the player's data must stay the same. `shuffleHidden` exchanges hidden cards with each other.
