# Bots

A computer player is a **bot**. It gets what a player gets: the view, the available actions, and its own random numbers. It returns a command, and never sees the state.

## Write a bot

A bot implements `Bot`. This one plays Tic-tac-toe: it takes the middle when it can, and otherwise any free cell.

```ts
import type { Bot } from '@boardgame-studio/sdk';

interface View {
  readonly board: readonly (string | null)[];
}
interface PlaceMark {
  readonly type: 'PLACE_MARK';
  readonly cell: number;
}

export const middleFirst: Bot<View, PlaceMark> = {
  chooseCommand({ actions, random }) {
    return actions.find(({ cell }) => cell === 4) ?? random.pick(actions);
  },
};
```

Use only the `random` that the bot gets. Then a simulation with the same seed goes the same way again.

`randomBot` picks any listed command. Every game with [`getAvailableActions`](GAME_SDK.md#available-actions) offers it as `Random`, after its own bots, unless it lists a random bot itself. A bot that looks ahead is in the plugin [ISMCTS](PLUGINS.md#ismcts).

## List the bots

`defineBots` lists the bots that a game offers. The list is the default export of `core/src/bots/index.ts`, and every host shows it in this order when a person chooses who plays:

```js
import { defineBots } from '@boardgame-studio/sdk';

export default defineBots([
  { id: 'easy', name: 'Easy', bot: easy },
  { id: 'hard', name: 'Hard', description: 'Looks further ahead, and takes longer.', bot: hard },
]);
```

The `id` names the bot in settings and saved matches, so keep it when you change the `name`.

## The time for a move

A computer player has 5 seconds for one move in the Studio and in `bgs play`. The choice it receives names the limit as `timeLimit`, so a bot that searches can stop in time. A bot that needs more sets its own `timeLimit`, in milliseconds. When a bot goes over its limit, the host plays a random listed command for it, and the Studio shows a notice. A game without `getAvailableActions` stops with an error instead.

In the Studio, bots think in a worker, so the page stays responsive and a search over the limit is stopped. Their views, commands and results must be plain data. In `bgs play`, the bots run in the same thread, so a bot that never returns cannot be stopped there, and a late answer still counts.
