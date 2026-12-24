# Rules

The same rules run in tests, simulations, a browser and a hosted match. So they know nothing about where they run, they always give the same result, and they decide what each player may know.

## The SDK owns the contract

- `sdk` has the types of a game, randomness, and optional helpers. It depends on no other package of the core.
- `core-engine` runs any game, and never imports a specific one. It depends on the SDK, and not the other way round, so a game installs one small package.
- The rules of a game import only `sdk` and the `core` levels of plugins.
- All of this runs wherever JavaScript runs. The packages compile without the types of the DOM and of Node.js, so `document` or `process` is a type error there. `tooling/boundaries/layers.js` lists what each package may import.

## A match is deterministic

The same version of the rules, players, options, seed and commands always give the same match. Replays, undo, simulations, reports and bug reports depend on it.

- **State is plain JSON:** `null`, booleans, finite numbers, strings, arrays and plain objects. JSON drops or changes everything else, such as `undefined`, `NaN`, `-0`, dates, maps and classes. The same holds for commands, events, options and views.
- **Transitions are pure.** They get the state, a command and a context, and return a new state with events, or a rule error.
- **Randomness comes from the context.** The engine keeps the state of the generator outside of the game state. A refused command leaves it unchanged, because illegal attempts must not change later dice.
- **Time is an input.** Rules never read a clock. A game declares a time limit, the host watches it, and a timeout is a command in the history like any other.
- **Nothing that differs between computers:** integers where possible, no `localeCompare` or `toLocaleString`, and care with functions such as `Math.sin`.
- **The version of the rules** is a whole number that grows when the same seed and commands could give a different match. A match continues only with the version that it started with.

## A player receives only what they may know

Whoever plays can read everything that reaches their device, so hiding a card in the picture protects nothing. The full state and the raw events never leave the host.

| Data                | How it is protected                                                      |
| ------------------- | ------------------------------------------------------------------------ |
| State               | `getPlayerView(state, playerId)` returns what the player may see         |
| Events              | `getPlayerEvent(event, playerId)` returns the player's version or `null` |
| Available actions   | The game calculates them for one player, from what that player may know  |
| Rule errors         | Only the acting player gets them, and they contain no hidden facts       |
| Seed and randomness | Never sent to a player during a match                                    |

- `getPlayerEvent` is required. A game without secrets returns the event unchanged, and its code then shows that choice.
- **An ID must not reveal a secret.** A hidden card has no ID that names it, and none that stays the same when the card moves between hidden places.
- **The player comes from the session,** and never from a command.
- **Local matches work the same way,** so a leak shows during development. The state inspector of the Studio is the one exception.
- **Spectators** see what every player knows. The host cannot calculate that from the views, because each game has its own shape, so the game writes it: `spectators.getView` and `spectators.getEvent`. A game without `spectators` cannot be watched.
- `checkPrivacy` of the testkit looks for leaks: it changes only the hidden state, and what a player gets must stay the same.

## What we chose not to do

- **Events marked public or private:** an event that is partly hidden would need two events.
- **Only views, and no events:** nothing could leak through events, but animations and the log would have to guess what happened.
- **Moving a saved match to newer rules:** a hosted match keeps the build that it started with.
