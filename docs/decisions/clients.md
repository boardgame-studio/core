# Clients

Two people should be able to build the two halves of a game apart from each other. One writes the rules. The other decides how a player sees and plays them: in HTML, with Pixi, in 3D or in a terminal.

A **client** is the half that shows a game. In the protocol and the kits it is called a renderer.

## The client owns the player's experience

The core of a game receives commands, checks them, and sends each player what that player may know. Everything else is the client's choice: the look, the gestures, the layout, what is on the screen and what is in a panel, small screens, animations, and the choice in progress, such as two marked cards.

- A client never sees the state of the game. It needs only the types of the core, so it can be written without the source of the rules.
- It cannot cheat, because the core checks every command.
- The choice in progress stays on the player's device. A game where others must see it uses a command.
- Accessibility belongs to each client. The kits have parts for it.

## The host connects them

A **host** runs the core and connects it to clients: the page of the game, the terminal, a test, or a server. It decides who plays, which players are bots, and how long a move may take. In hot seat it also hides the screen between two people. The same messages travel in memory, through `postMessage`, a network or a terminal.

## The renderer protocol, version 2

[CLIENTS.md](../CLIENTS.md) describes every field. These rules are the reason for its shape:

- **Every update is a snapshot.** It is enough to draw the whole picture, and the picture is the same with `events: []`. Events only say what changed, for animations. So a host may skip a revision, send one twice, or start anywhere, and reconnecting needs nothing special.
- **Every command has an ID,** which the session makes. A command that arrives twice runs once, and a refusal names the command that it answers. A client can show which moves are still on their way.
- **Time is what is left, and not a moment.** `remainingMs` does not depend on the clock of a device.
- **A client reports what it has shown.** The host waits for that before a bot moves, so a player sees each move.
- **Texts for the log are written once.** The core may export `describeEvent`. It gets only the player's version of an event, so it cannot tell a secret.

## Clients share code only through libraries

| What the code is about                                            | Where it goes                                     |
| ----------------------------------------------------------------- | ------------------------------------------------- |
| No mechanic of a game: images, panels, dragging, tweens, a camera | A kit: `renderer-kit-dom`, `-pixi` or `-terminal` |
| A mechanic, such as how playing cards look                        | A level of a plugin: `/dom` or `/pixi`            |
| One game, but several of its clients                              | `client/shared` in the game                       |
| One client                                                        | That client                                       |

- Code moves when two places already repeat it, and not before.
- **A kit is a library, and not a layer.** It has helpers that a client may call. It has no model of a game: no scene, no nodes, and no intents. It never owns the loop, the layout or the input. A helper that needs to know the game belongs in the game.

## What we chose not to do

- **A shared scene between the core and the picture.** We had one until December 2026: an adapter described nodes and panels, and a renderer drew them. Two clients could then not differ in layout or gestures, a terminal could not use it, and each new kind of freedom needed a change to the contract.
- **The whole state for the client:** simpler to write, but it shows every secret.
- **Clients that send clicks, which the core turns into commands:** the core would have to know about clicks and drags.
- **Two versions of the protocol at the same time:** every host would need two paths, and there are few clients.
