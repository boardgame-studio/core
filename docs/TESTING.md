# Tests

## A match in a few lines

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

Cover at least setup, legal moves, illegal moves, the end of the game, and what each player can see. The [Tic-tac-toe tests](https://github.com/boardgame-studio/games/blob/main/tic-tac-toe/core/test/rules.test.ts) are an example.

## Many generated matches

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

## Whole matches with bots

`playMatch` from `@boardgame-studio/runtime-headless` plays a complete match with [bots](BOTS.md). `expectReplay` plays a saved match again and checks that it still ends in the same way.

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

## A client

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
