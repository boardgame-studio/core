# SDK review

> This review was written before [ADR 10](../ADR/0010-no-scene-toolkit.md). The presentation contract and the scene toolkit that it mentions no longer exist.

We reviewed the SDK after three reference games, and again after five.

## After three games

- Date: 2026-12-17
- Games: Tic-tac-toe, Oware, and Hearts

The presentation work depends on the SDK. This review lists what was awkward or repeated while we wrote the three games, and what we did about it.

### Findings

| #   | Finding                                                                                                                  | Games         | Decision                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------ |
| 1   | Finding the next player, the opponent, or the player across the table takes index arithmetic and a fallback value        | Oware, Hearts | **Fixed:** `getPlayerAfter(players, playerId, seats)`                                      |
| 2   | The last card of a round, the score, and the new deal happen in one command, so the view never showed the finished round | Hearts        | **Fixed in the game**, and the guide explains it. See below                                |
| 3   | `checkPrivacy` reported a card that was public in an event and hidden again after the new deal                           | Hearts        | **Fixed** in the previous pull request: `eventSecrets`                                     |
| 4   | Reading a record needs a fallback: `hands[playerId] ?? []`                                                               | Hearts        | **Rejected.** The strict compiler option finds real mistakes, and a helper would hide them |
| 5   | Changing the cards of every player needs a small function in the game                                                    | Hearts        | **Rejected for now.** Only one game needs it. We add a helper when a second one does       |
| 6   | A list of seats that own a part of the board                                                                             | Oware         | **Rejected.** It is specific to the board of each game                                     |
| 7   | A game without secrets still writes `getPlayerEvent`                                                                     | Both others   | **Rejected.** [ADR 4](../ADR/0004-player-privacy.md) wants this choice to be visible          |
| 8   | `getAvailableActions` lists all 286 ways to choose three cards                                                           | Hearts        | **Moved to [MAL-134](https://linear.app/maleksandar/issue/MAL-134).** See below            |

#### One command with several results

`transition` returns one new state, although a command can cause a chain of results. The events describe the chain, but a player who opens the match later sees only the view.

We considered a command such as `START_NEXT_ROUND` that every player must send. We rejected it, because simulations and computer players would have to send commands without a decision.

The rule is now: **keep in the view what players must still see.** Hearts keeps the last trick and the points of the last round until the next ones replace them.

### What worked well

- Simultaneous choices needed nothing special. The passing phase of Hearts returns four active players, and `Phase` removes them one by one.
- Oware and Hearts share one function between `transition` and `getAvailableActions`, so the two always agree. `checkGame` confirms it.
- The privacy check found real mistakes while we wrote Hearts, and it found the leaks that we planted to test it.
- No contract changed. All three games use the same `GameDefinition` as at the end of Phase 1.

### Other kinds of games

None of the three games has a hex board or worker placement, although we want to support both. This is our judgment and not a proof.

| Topic                   | Hex games                                                                                 | Worker placement games                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| State                   | Fits: a record with keys such as `"2,-1"`                                                 | Fits: resources, scores, and the owner of each place are plain data                                |
| Turns and phases        | Fits                                                                                      | Fits: `nextTurn` skips players who passed, and `Phase` covers rounds with several steps            |
| Missing helpers         | Neighbors, distance, and lines on a hex grid. The grid helpers are only for square boards | None that we know                                                                                  |
| **Many possible turns** | A move with several steps can have thousands of variants                                  | A choice of a place, a payment, and a reward multiplies quickly                                    |
| Effects that wait       | Rarely needed                                                                             | Effects that ask another player for a choice need a queue in the state, which each game must write |

**The main risk is the size of the list of actions.** Computer players need it, and it is built after every command. A game can split a turn into several small commands, which keeps the list short. At that time, no game had tried it. Tablić does it now, as the next part describes.

MAL-134 tests both risks with a small prototype before the first public release.

## After five games

- Date: 2026-12-17
- New games: Ne ljuti se čoveče and Tablić

We chose two games that people in Serbia know well, and that differ from the first three. **No contract of the platform changed for them.** The rules, the picture, the computer players, the replay, and the Studio worked with the existing model.

### What the new games tested

| Part of the model                                 | Game               | Result                                                                                                               |
| ------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| A die in the middle of a turn                     | Ne ljuti se čoveče | Fits. `ROLL` is a command, and the number stays in the state until the move                                          |
| A turn that ends without a decision               | Ne ljuti se čoveče | Fits. The same command passes the turn, and the view keeps the last roll, so that everybody can see why              |
| Players who finish before the others              | Ne ljuti se čoveče | Fits. `ranking` has the places                                                                                       |
| A piece that moves field by field                 | Ne ljuti se čoveče | Fits. Several `move` effects in a `sequence`, each with `from` and `to`                                              |
| Several options                                   | Ne ljuti se čoveče | Fits the rules. The form in the Studio needs work, see finding 12                                                    |
| **A turn with several small commands**            | Tablić             | **Works.** In 36 random matches, the longest list had 22 commands. One command for a whole turn would need up to 255 |
| Teams                                             | Tablić             | The rules need nothing new. The platform does not know the teams, see finding 10                                     |
| A deck that is dealt in parts, over several deals | Tablić             | Fits, with the rule from the first review: keep in the view what players must still see                              |

The small commands have a price. A played card cannot go back to the hand, because the others have already seen it. When this is not acceptable, the picture can collect the parts of a choice in its interaction state, as Hearts does with the three cards.

### Findings

| #   | Finding                                                                                                        | Games              | Decision                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------- |
| 9   | The face and the name of a playing card are the same code in two games                                         | Hearts, Tablić     | **Done:** the plugin `@boardgame-studio/plugin-playing-cards`, see [ADR 7](../ADR/0007-plugins.md) |
| 10  | Partners win together, but the platform says that they "share the win", as after a tie                         | Tablić             | **Open:** [MAL-146](https://linear.app/maleksandar/issue/MAL-146)                               |
| 11  | A phone on its side needs its own layout, but `getScreenSize` does not tell it apart from an upright phone     | Both new games     | **Planned:** [MAL-147](https://linear.app/maleksandar/issue/MAL-147)                            |
| 12  | The Studio shows options with their names from the code, and does not align the switches                       | Ne ljuti se čoveče | **Planned:** [MAL-148](https://linear.app/maleksandar/issue/MAL-148)                            |
| 13  | Placing any number of cards in an area, as large as possible, takes about 30 lines                             | Tablić             | **Rejected for now.** Only one game needs it                                                    |
| 14  | A card that comes back in the next deal needs the number of the deal in its ID, or it seems to be the same one | Hearts, Tablić     | **Rejected.** It is one line, and only the game knows when a card is a new one                  |

The five games still have no hex board and no worker placement, so [MAL-134](https://linear.app/maleksandar/issue/MAL-134) stays necessary.

## After six games

- Date: 2026-12-18
- New game: Gem Rivals, with the rules of Splendor Duel and art of our own

Gem Rivals is the first game with a shared board of tokens, a market of cards, and three ways to win. **No contract of the platform changed for it.**

### What the new game tested

| Part of the model                              | Result                                                                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Optional steps before the main action          | Fits. A `stage` in the state says what is still allowed, and each step is its own command                              |
| Steps after the main action                    | Fits. A list of steps in the state: an ability, a royal card, returning tokens. A step that is not possible is skipped |
| Another turn                                   | Fits. `getActivePlayers` returns the same player again                                                                 |
| A bag of tokens in a random order              | Fits. The state keeps only how many tokens of each kind are in the bag. A refill shuffles them                         |
| A card from a deck that only its owner sees    | Fits. The view and `getPlayerEvent` hide it, and the privacy check exchanges hidden cards of the same level            |
| 67 different cards                             | Fits. Each card is one SVG image, drawn from the card data. A test checks that the files match the data                |
| A computer player of the game                  | Fits. A greedy player wins 8 or more of 10 matches against a random one                                                |
| Three layouts: whole window, upright, sideways | Works. The game tells a phone on its side apart by itself, see finding 11                                              |

### Findings

| #   | Finding                                                                                                                                     | Decision                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 15  | `getAvailableActions` receives the view. The rules list legal commands from the state, so the game builds a small state from the view again | **Rejected.** About 40 lines in one game. It keeps the rules and the list of commands the same code |
| 16  | A group cannot be clicked, so a card made of several nodes cannot be one button                                                             | **Planned:** [MAL-177](https://linear.app/maleksandar/issue/MAL-177)                                |
| 17  | A sprite has no outline, so a marked token needs a ring of its own                                                                          | **Planned:** [MAL-177](https://linear.app/maleksandar/issue/MAL-177)                                |
| 18  | Finding 11 again: the game needs its own test for a phone on its side                                                                       | **Planned:** [MAL-147](https://linear.app/maleksandar/issue/MAL-147)                                |

## After seven games

- Date: 2026-12-19
- New game: Three Fronts, with the rules of Air, Land & Sea and its expansion, and names and art of our own

Three Fronts is the first game with a match of several battles, abilities that chain and interrupt, and cards that change face. It needed a new plugin for computer players that search ([ISMCTS](../../plugins/ismcts)), but **no contract of the platform changed for the rules.** The presentation contract gained dialogs, drawers and tables, and the Studio gained a log of moves and the guides of a game.

### What the new game tested

| Part of the model                         | Result                                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A match of several battles                | Fits. A battle ends inside one command: the rules score it, turn the fronts, swap the roles and deal again. The view keeps a history of battles                |
| Abilities that chain and interrupt        | Fits, with work. A stack of tasks in the state. A step waits for a choice, and a task such as "end the turn" runs when it reaches the top, see finding 20      |
| A step for the other player within a turn | Fits. `getActivePlayers` names the player of the top step. The other player gives a card in Exchange, then the turn goes on                                    |
| Cards that change face                    | Fits. A card on the table has `faceUp`. `getPlayerEvent` hides the card of a face-down play, and the animation flips the sprite                                |
| Hidden cards that become public           | Fits. The state lists cards that a player has seen, such as a card given in Exchange. The privacy check exchanges only the cards that are still unknown        |
| A computer player that searches           | Fits. The game gives the plugin a way to deal the unknown cards and a score for a state. Medium won 21 of 24 matches against the greedy player                 |
| A log of moves                            | Fits. `describeEvent` in the rules writes one sentence for each event, from the player's own version of it. Events now name the front, because the fronts move |
| Rules and a player aid                    | Fits. Two Markdown files with a picture of each card, listed in `game.json`                                                                                    |

### Findings

| #   | Finding                                                                                                                                             | Decision                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 19  | The presentation check finds a secret as a word. A dialog that lists every card looks like a leak, and a leak by position is not found              | **Dropped:** the check left with the scene toolkit ([ADR 10](../ADR/0010-no-scene-toolkit.md)) |
| 20  | Gem Rivals and Three Fronts both write a stack of steps that skips a step without a choice. It is about 80 lines, and the hardest part to get right | **Planned:** [MAL-217](https://linear.app/maleksandar/issue/MAL-217), with a low priority   |
| 21  | A game had no way to say in words what happened, so a log would show only the types of events                                                       | **Done:** `describeEvent`, [MAL-186](https://linear.app/maleksandar/issue/MAL-186)          |
| 22  | The players had no rules next to the table                                                                                                          | **Done:** `guides` in `game.json`, [MAL-187](https://linear.app/maleksandar/issue/MAL-187)  |
| 23  | A new battle replaces the whole table at once, without an animation that clears it                                                                  | **Rejected for now.** The game can fade each card, and a clear table is easy to read        |
| 24  | The hard computer player needs about 100 seconds for 12 matches, too slow for the tests                                                             | **Rejected.** It is the game's choice. Its test plays only Easy and Medium                  |

The search player and the board graph are plugins that other games can use. Light & Shadow ([MAL-183](https://linear.app/maleksandar/issue/MAL-183)) will test the graph.
