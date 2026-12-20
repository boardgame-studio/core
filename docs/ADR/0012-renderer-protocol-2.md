# 12. Renderer protocol version 2: command IDs, remaining time, pending commands, snapshots

- Status: Proposed
- Date: 2026-12-20
- Changes: [ADR 8](0008-renderer-owns-experience.md)

## Context

[ADR 8](0008-renderer-owns-experience.md) set up the protocol between a client and its host: the host sends updates and refusals, and the client sends commands and `shown`. It was made for a host in the same page or the same process. [ADR 11](0011-open-core.md) adds a hosted platform, where the host is a server and the client is in a browser far away. Four things are missing for that:

- **A command has no ID.** A client cannot tell which of its commands a refusal answers. A server cannot tell a command that arrives twice, after a lost answer, from a new one. The engine already accepts a `commandId` and returns the first outcome for a repeated one, but the protocol cannot carry it.
- **Time depends on the device's clock.** `deadline` is milliseconds since 1970. The clocks of a server and a phone can differ by seconds.
- **Each client invents its own "waiting".** Between a command and its answer, a client does not know if the host has it. Locally the answer comes at once, so nobody noticed. Across a network, every client would solve it alone.
- **No rule says that an update stands alone.** A client that reconnects, or that a replay moves to another revision, gets one update with no history before it. That works today because every client draws from `view`, but nothing written says it must.

After the repository split, a change to the protocol is a change across repositories. Today all 16 clients, both kits, both testkits and every host are in this repository, so the change is cheapest now.

## Decision

`RENDERER_PROTOCOL_VERSION` becomes `2`. Every host, kit, testkit and client moves to it at once, and version 1 is no longer accepted. The Studio refuses a client of version 1 with a message that names the change.

### Command IDs

- `SendCommand` gets `commandId`: a string of up to 100 characters, unique for the player within the match. The session of the protocol makes it, so a client keeps calling `session.send(command)`. `send` returns the ID.
- The host gives the ID to the engine (`submit(..., { commandId })`). A command that arrives again with the same ID gets the same answer and does not run twice.
- `CommandRefused` gets the `commandId` that it answers.
- `RendererUpdate` gets `commandId`: the ID of this player's command that made this revision, or `null` when something else made it, such as another player, a computer player, a timeout or an undo.

### Remaining time

`deadline` goes away. `RendererUpdate` gets `remainingMs`: how many milliseconds the active players have left, measured by the host when it sends the update, or `null` without a time limit. A client that wants a clock adds it to its own time when the update arrives. The time in transit is lost, which errs on the side of the player.

### Pending commands

The session of the protocol keeps the commands that the host has not answered yet. `RendererSession` gets `pending`: the IDs of the commands sent and not yet answered, oldest first. A command counts as answered when a refusal names it, or when an update names it in `commandId`, or when an update arrives for a later revision than the one the command was for. Listeners hear about a change of `pending` through `onMessage`, as they hear about updates now.

The host sends nothing extra for this. The answers it already sends are enough, once they carry the ID.

### Every update is a snapshot

- An update must be enough to draw the whole picture: `view`, `actions`, `activePlayers`, `result`, `names` and `remainingMs` describe the revision completely.
- `events` only say what happened since the update before, so that a client can animate it. A client must draw the same final picture with `events: []`.
- A host may skip revisions, send the same revision twice, or start with any revision. `checkRenderer` keeps testing this by sending updates out of order and without events, and it adds a check that a client draws the same text with and without events.

### What does not change

- The order and meaning of `shown`, and the rule that the host waits for it before a computer player moves.
- The way a client starts and stops, and the hosts of the Studio, the terminal and the tests.
- The view, the commands and the events of a game stay unchecked JSON to the protocol.

## Consequences

- A hosted match can lose a message without harm: the client sends the command again with the same ID, and the engine answers it once.
- Clocks on different devices no longer matter.
- Clients can show "sent, waiting" in the same way, from `session.pending`. Locally the list is empty again within the same step.
- Every client, both kits, both testkits, the local runtime, the game page, `bgs play` and the docs change in one pull request. Games outside this repository would have to move too, but there are none yet.
- The local runtime keeps its own clock for time limits. It turns its deadline into `remainingMs` when it sends an update.

## Alternatives considered

- **Support version 1 and version 2 for a while.** It would let clients move one by one, but every host would need two code paths, for clients that are all in this repository.
- **A message from the host that confirms receipt** (`received`, with the ID) for the pending state. It is one more message to send, order and test, and the refusal and the update already answer every command.
- **Keep `deadline`, and send the host's time with each update** so that the client can correct its clock. It is more to get wrong than a duration.
- **Let the client make the command ID.** A client could reuse IDs by mistake. The session makes unique IDs for every client in the same way.
