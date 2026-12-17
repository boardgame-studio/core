# SDK review after three reference games

- Date: 2026-12-17
- Games: Tic-tac-toe, Oware, and Hearts

The presentation work depends on the SDK. This review lists what was awkward or repeated while we wrote the three games, and what we did about it.

## Findings

| #   | Finding                                                                                                                  | Games         | Decision                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------ |
| 1   | Finding the next player, the opponent, or the player across the table takes index arithmetic and a fallback value        | Oware, Hearts | **Fixed:** `getPlayerAfter(players, playerId, seats)`                                      |
| 2   | The last card of a round, the score, and the new deal happen in one command, so the view never showed the finished round | Hearts        | **Fixed in the game**, and the guide explains it. See below                                |
| 3   | `checkPrivacy` reported a card that was public in an event and hidden again after the new deal                           | Hearts        | **Fixed** in the previous pull request: `eventSecrets`                                     |
| 4   | Reading a record needs a fallback: `hands[playerId] ?? []`                                                               | Hearts        | **Rejected.** The strict compiler option finds real mistakes, and a helper would hide them |
| 5   | Changing the cards of every player needs a small function in the game                                                    | Hearts        | **Rejected for now.** Only one game needs it. We add a helper when a second one does       |
| 6   | A list of seats that own a part of the board                                                                             | Oware         | **Rejected.** It is specific to the board of each game                                     |
| 7   | A game without secrets still writes `getPlayerEvent`                                                                     | Both others   | **Rejected.** [ADR 4](ADR/0004-player-privacy.md) wants this choice to be visible          |
| 8   | `getAvailableActions` lists all 286 ways to choose three cards                                                           | Hearts        | **Moved to [MAL-134](https://linear.app/maleksandar/issue/MAL-134).** See below            |

### One command with several results

`transition` returns one new state, although a command can cause a chain of results. The events describe the chain, but a player who opens the match later sees only the view.

We considered a command such as `START_NEXT_ROUND` that every player must send. We rejected it, because simulations and computer players would have to send commands without a decision.

The rule is now: **keep in the view what players must still see.** Hearts keeps the last trick and the points of the last round until the next ones replace them.

## What worked well

- Simultaneous choices needed nothing special. The passing phase of Hearts returns four active players, and `Phase` removes them one by one.
- Oware and Hearts share one function between `transition` and `getAvailableActions`, so the two always agree. `checkGame` confirms it.
- The privacy check found real mistakes while we wrote Hearts, and it found the leaks that we planted to test it.
- No contract changed. All three games use the same `GameDefinition` as at the end of Phase 1.

## Other kinds of games

None of the three games has a hex board or worker placement, although we want to support both. This is our judgment and not a proof.

| Topic                   | Hex games                                                                                 | Worker placement games                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| State                   | Fits: a record with keys such as `"2,-1"`                                                 | Fits: resources, scores, and the owner of each place are plain data                                |
| Turns and phases        | Fits                                                                                      | Fits: `nextTurn` skips players who passed, and `Phase` covers rounds with several steps            |
| Missing helpers         | Neighbors, distance, and lines on a hex grid. The grid helpers are only for square boards | None that we know                                                                                  |
| **Many possible turns** | A move with several steps can have thousands of variants                                  | A choice of a place, a payment, and a reward multiplies quickly                                    |
| Effects that wait       | Rarely needed                                                                             | Effects that ask another player for a choice need a queue in the state, which each game must write |

**The main risk is the size of the list of actions.** Computer players need it, and it is built after every command. A game can split a turn into several small commands, which keeps the list short. We have not tried this in a real game.

MAL-134 tests both risks with a small prototype before the first public release.
