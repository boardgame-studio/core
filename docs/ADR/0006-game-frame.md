# 6. The Studio runs the game in its own frame

- Status: Accepted
- Date: 2026-12-17

## Context

The Studio shows a running game next to its tools. The simplest way is to mount the renderer inside the React application. The game and the Studio then share one page, with these problems:

- A game that is broken or half reloaded can break the Studio too.
- The game sees the size of the whole window, so the Studio cannot show it as on a phone.
- The Studio and the game must use the same copies of the platform packages.

## Decision

The game runs in a frame (`iframe`) with its own page. The Studio talks to it only with messages.

| Page        | Contains                                                         |
| ----------- | ---------------------------------------------------------------- |
| Studio page | React, the tools, and the settings of a match. No code of a game |
| Game page   | The rules, the adapter, the local runtime, and the renderer      |

- The CLI contains a build of the game page with the runtime and the renderer. The local server adds the code of the game to it. Both use the SDK from the game's own dependencies.
- The session lives on the game page. The Studio holds only copies of what it shows.
- Messages are plain JSON, sent with `postMessage`. Both sides check the origin and the content of each message.
- The messages have a version number, because the Studio and the game can use different platform versions.

### Messages

The package `studio-protocol` describes every message. The Studio starts and controls a match, sends commands as any player, and opens recorded matches. The game page answers with the complete match after each change, and reports errors.

### Addresses

The Studio has the address `localhost`, and the page of a game has `<id>.localhost`, on the same port ([ADR 5](0005-game-projects.md)). The browser treats them as different websites:

- The game cannot use the API of the local server.
- We tested an endless loop in the rules with Chrome in December 2026. The Studio continues to work, because each website has its own process. With the same address for both, the Studio freezes too.
- After such a loop, a new game page with the same address does not load, because it gets the process that is stuck. So the Studio then uses a new address, such as `<id>--2.localhost`. An id never contains two hyphens in a row, so the Studio still knows the game.

### Code changes

A change of any file of the game loads the game page again. The Studio then sends the current match, and the page repeats its commands with the new code. When the new rules refuse a command, the match continues from the revision before it, and the Studio explains why.

### What this does not do

The frame is not a security sandbox. The rule from [ADR 5](0005-game-projects.md) stays: a local game runs with the permissions of the developer.

## Consequences

- The Studio can reload the game page at any time, and nothing of the old game stays.
- The Studio can give the game page the size of a phone.
- React never mounts the renderer, so strict mode cannot start it twice.
- Every tool needs a message. This is more work than a function call, but it keeps the border between the Studio and games clear.
- Sending a large state after each move costs time. We measure it with Hearts before we optimize.
- An endless loop in the rules does not freeze the Studio in Chrome, because the two pages have different addresses. See below.
- Key presses inside the frame do not reach the Studio.

## Alternatives considered

- **The renderer inside the React application.** Less code at the start, but with the problems above.
- **A separate browser window.** It isolates the game as well, but the tools and the game are then hard to see together.
- **The rules in a web worker.** This solves the endless loop, but not the size, the styles, or the package copies. We can still add it later inside the game page.
