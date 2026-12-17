# 2. Games are deterministic

- Status: Accepted
- Date: 2026-12-17

## Context

Replays, undo, simulations, and bug reports all depend on one promise: the same inputs always give the same match. The inputs are the game version, the players, the options, the seed, and the ordered list of commands.

## Decision

### State is plain JSON data

Game state, commands, events, options, and player views contain only `null`, booleans, finite numbers, strings, arrays, and plain objects.

`undefined`, `NaN`, `-0`, dates, maps, sets, and class instances are not allowed, because JSON drops or changes them. `isJsonValue` in `game-sdk` checks this rule.

### Transitions are pure

A transition receives the state, the command, and a context. It returns a new state with events, or a rule error. It does not change its inputs.

### Randomness comes from the context

- Rules use the seeded random number generator in the context, never `Math.random()`.
- The engine owns the generator's state and saves it in snapshots, outside the game state.
- A rejected command leaves the generator unchanged. Otherwise, illegal attempts would change future dice rolls.

### Time is an input

- Rules never read a clock.
- A game can declare a deadline. The runtime watches the clock and submits a timeout command when the deadline passes.
- The timeout is stored in the history like any other command, so a replay needs no clock.

### Rules avoid results that differ between environments

- Use integers where possible. Functions such as `Math.sin` and `Math.pow` can differ slightly between JavaScript engines.
- Do not use locale-dependent functions, such as `localeCompare` and `toLocaleString`.

### The game version describes the rules

Each game has an integer `version`. It increases when the same seed and commands could produce a different match. A change to texts, artwork, or the presentation does not increase it.

A replay stores the game ID, the game version, the engine version, and the git commit when it is known. It is guaranteed to reproduce only with the same game and engine versions. With other versions, the engine warns and reports the first difference.

## Consequences

- Any match can be reproduced from a small file.
- Game authors cannot use `Map`, `Set`, or classes in state. They use plain objects and arrays.
- Authors must remember to increase `version`. Replay tests with recorded matches help to catch a forgotten increase.
- Moving a saved match to a newer game version is not supported.
