# 8. The renderer owns the player's experience

- Status: Accepted
- Date: 2026-12-19
- Replaces: [ADR 3](0003-renderer-boundary.md)
- Changed by: [ADR 10](0010-no-scene-toolkit.md), [ADR 12](0012-renderer-protocol-2.md)

## Context

[ADR 3](0003-renderer-boundary.md) put a presentation adapter between a game and its renderer. The adapter builds a scene: where each node is, which panels and drawers exist, and whether a node is clicked or dragged. The renderer only draws that scene.

That made the renderer replaceable as a technology, but not as an experience:

- Two renderers cannot make different choices. In Three Fronts, the adapter plays a card with two clicks, so no renderer can offer a drag.
- A renderer cannot keep the scores on the screen while another puts them in a panel. The adapter decides that, and also opens and closes the panel.
- The adapter decides how the picture changes on a small screen.
- A renderer that is not a scene, such as a program in a terminal, is not possible.

We want two developers to build the two halves of a game independently. One writes the rules. The other writes how a player sees and plays them, in a browser, in 3D, or in a terminal.

## Decision

### The core of a game and its renderers are separate

**The core** holds the state and the rules. It is today's game definition, with its computer players. It:

1. receives a command from a player;
2. checks it, changes the state, and makes events;
3. sends each player's renderer what that player may know.

**A renderer** shows the match to one player, and sends that player's commands. It never sees the whole state, because it runs on the player's device. Everything else is its own choice:

- how the game looks;
- how a player acts: a click, a drag, a key, or a typed line;
- what stays on the screen, and what goes into a panel, a tab, or a dialog;
- how it fits a small or a large screen;
- the choice in progress, such as two marked cards;
- animations, from the events it receives.

The core is one package. Each renderer is its own package, which depends on the core only for its types: the view, the commands, and the events. `game.json` lists the renderers of a game.

### What the core sends

After each change, and when a renderer starts, the renderer of one player receives an **update**:

| Field           | Contains                                                               |
| --------------- | ---------------------------------------------------------------------- |
| `playerId`      | The player who looks                                                   |
| `revision`      | The revision of the match                                              |
| `view`          | `getPlayerView` for this player                                        |
| `actions`       | The commands this player can send now. Empty for others' turns         |
| `events`        | `getPlayerEvent` for this player, for the change since the last update |
| `activePlayers` | The players who may act now                                            |
| `result`        | The result of a finished match, or `null`                              |
| `names`         | The name to show for each player                                       |
| `deadline`      | When the time for a move ends, or `null`                               |

A command that the core refuses comes back to the renderer of the player who sent it, with its rule error.

### What a renderer sends

- **A command of the game.** The core checks every command, as it does today. A renderer cannot cheat, and it does not have to check the rules itself. It may offer only the commands in `actions`, so that players do not try moves that cannot work.
- **"Shown"**, with a revision, when its picture of that revision is complete, animations included. The host waits for it before a computer player moves, so a player sees each move.

### The host connects them

A **host** runs the core and connects it to renderers: the game page in a browser, the Studio, a server, or the terminal. The host decides who plays, which players are computer players, and the time for a move. In hot seat, the host also hides the screen between two people. A renderer does not need to know about these.

The same messages travel in memory, through `postMessage`, through a network, or through a terminal. They are plain JSON data.

### Texts for the log

The core package may export `describeEvent`: one short sentence for an event, such as "Ana played Escort face up in Sky". The Studio's log and every renderer can use it, so the words are written once. A renderer may use its own words. Without `describeEvent`, the Studio uses `describeEventByDefault`. The function receives only the player's version of an event, so it cannot tell a secret.

### The scene contract becomes a toolkit

> [ADR 10](0010-no-scene-toolkit.md) retires this toolkit. Renderers are written by hand, and share code through kits and plugin levels.

The presentation contract, the presentation SDK, and the Pixi renderer stay as an **optional toolkit** for browser renderers. A game that likes them builds a renderer with them. `createSceneRenderer(adapter)` turns an adapter into a renderer. The adapter keeps its choice in progress, its effects, and its scene, and all of them are inside the renderer now.

The toolkit is no longer a boundary. The rest of the platform does not know scenes, nodes, or intents.

### Privacy stays as it was

[ADR 4](0004-player-privacy.md) still holds. A renderer receives only the player's view, the player's events, and that player's actions and rule errors. A renderer is the only code that runs on the player's device, so it is where a leak would show.

## Consequences

- Two renderers of the same core can differ in everything a player sees and does.
- A renderer can be written without the source of the rules. It needs only the types of the core and recorded matches, which the renderer testkit plays to it.
- Each renderer is more work than an adapter, because it decides its own layout and input. The toolkit keeps today's amount of work for games that want a scene.
- Accessibility belongs to each renderer. A renderer in a terminal is accessible in its own way. The toolkit keeps its keyboard control and screen reader support.
- The Studio's tabs talk to the host, not to the renderer, so they work with any renderer.
- All seven games move to the toolkit first, with no change to how they look or play. New renderers come after that.

## Alternatives considered

- **Keep the scene, and let it describe meaning instead of form.** Panels would have roles, and actions would say "move this to there" instead of "drag". A renderer would get some freedom. But it would still be a scene, a terminal could not use it, and every new kind of freedom would need a change to the contract.
- **The renderer receives the whole state.** It would be simpler to write. But a player can read everything that reaches the device, so this would show every secret.
- **The renderer sends intents, and the core turns them into commands.** This is ADR 3. The core would have to know about clicks and drags.
