# Teach the game

A tutorial shows a new player the game in a match. Guides have the rules to read.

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
- An image shows an asset by its ID: `![Queen of spades](cards/queen)` shows `client/assets/cards/queen.svg`. Images of plugins have their prefix, such as `playing-cards:card-back`.
- The Studio refuses a game whose guide file is missing or has no heading for its title.
