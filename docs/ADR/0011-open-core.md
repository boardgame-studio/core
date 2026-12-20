# 11. An open core on your own computer, and a closed platform beside it

- Status: Accepted
- Date: 2026-12-20
- Changes: [ADR 5](0005-game-projects.md)
- Amended: 2026-12-20, the repositories are public, the core is published to npm, and the Studio stays in core (see the end)

## Context

The first plan aimed at a public release at M4: packages on npm, a product that anyone could host themselves, and a sandbox only much later. The code has outgrown that plan. The core of a game knows no browser, every client gets only filtered views, matches are deterministic, and the game page runs in its own origin. Those are the properties that a hosted service with games from many designers needs.

On 2026-12-20 the project owner set a new direction:

- There will be no public release any time soon.
- Designers get everything they need to make and test a game on their own computer, for free and in the open.
- A closed platform adds accounts, namespaces, hosted matches and managed services, and runs designers' code in a sandbox.

The work to get there is in [the architecture direction](../ARCHITECTURE_DIRECTION.md). This record holds the decisions that should last.

## Decision

### Three repositories

| Repository | Licence   | What it holds                                                                                                                                     |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| core       | Open, MIT | The SDK, the engine, the runtimes, the protocols, the client kits, the testkits, the plugins, the CLI, the Studio, the game page and the template |
| games      | Open      | The reference games, built from the published core like any designer's game                                                                       |
| platform   | Closed    | Accounts, namespaces, the game registry, hosted matches and simulations, billing and managed AI                                                   |

Until the split (M3.7), all of it except the platform lives in this repository, and `games/` already uses the core only as packed packages.

The core is published to npm and GitHub Packages (see the amendment). The other repositories pin its versions, as an outside designer would.

### The boundary rule

- **Everything one designer needs on their own computer is open:** designing, testing, simulating, playing locally and playing on the local network.
- **Everything that needs accounts, shared storage or our compute is the platform:** namespaces, visibility, hosted matches, hosted simulations, managed AI keys and billing.

The open core is never weakened to sell the platform. The platform depends on the core like any other user, and the core never depends on the platform.

### The core knows no users

The core knows a game by its `id` and its rules `version`, and players only as seats (`p1`, `p2`, …). It never learns about users, namespaces or tiers. The platform names a published game `owner/game@bundleVersion` and maps accounts to seats when a match starts. As [ADR 4](0004-player-privacy.md) says, a player's identity comes from the session, never from a command.

### The Studio runs locally

The Studio needs no account. Signing in to the platform is optional, and it adds publishing, hosted playtests and managed services. Locally, a designer uses their own API keys for AI agents.

### The platform runs designers' code in a sandbox

Any designer can publish a game to their namespace. The platform runs its rules and agents in isolation, and it stores and runs only game bundles, never source folders.

### Six contracts between the repositories

Each contract is versioned and tested, and a change to one is a change across repositories:

1. **The Game SDK.** It follows semver, and `platform` in `game.json` names the range.
2. **The game bundle,** the output of `bgs build`: the manifest, the rules bundled for a sandbox, the agents, the built clients, the assets and a content hash.
3. **The renderer protocol** between a client and its host. It is the same locally and hosted.
4. **The local server API** (`studio-protocol`), between the Studio and the local server.
5. **The platform API contract,** an open package of schemas that the closed platform implements. The Studio and the CLI use it to sign in and publish.
6. **The data formats:** the game manifest, saved matches and simulation reports.

### What changes in ADR 5

- **"Before the first public release"** no longer holds as a milestone. The template test and `pnpm test:games` install the packed core, and from M3.7 the core is published (see the amendment).
- **Trust:** locally, a game still runs with the designer's own permissions and without a sandbox. There is no self-hosted server. A hosted game always runs in the platform's sandbox, which arrives with the platform (M5), not with the AI agent.

## Consequences

- The seams between the future repositories must be clean before the split. That is the work of M3.6: one match host core, protocol version 2, the game id in `game.json`, one loader, the game bundle, rules safe for a sandbox, local settings and secrets, and `studio-project`.
- A change to a contract costs more after the split, so contracts get versions and compatibility tests now.
- The reference games become the proof that an outside designer can build a game from the published core.
- The core stays useful without the platform, so a designer who never signs in loses nothing that runs on their computer.
- The old development plan and the SDK review move to `docs/history/`. The [roadmap](../ROADMAP.md) links the records and the milestones.

## Alternatives considered

- **A public release first, and a platform later.** Packages on npm and a self-hosted product would fix the APIs in public before the seams for a hosted platform exist.
- **One repository for everything, including the platform.** It is simpler to change, but closed code would live next to open code, and the core could start to depend on the platform without anyone noticing.
- **An open platform, self-hosted by anyone.** It would need everything the platform needs, such as accounts, sandboxes and billing, in a form that others can run, long before we know what the platform is.
- **No sandbox: the platform runs only trusted games.** It is simpler, but then a designer cannot publish without our review, which is the main thing the platform offers.

## Amendment of 2026-12-20

The owner changed three things before the split (M3.7):

- **The open repositories are public,** in the GitHub organization `boardgame-studio`. Their history keeps its commits, with the author email rewritten to the GitHub noreply address.
- **The core packages are published to npm and to GitHub Packages,** with the same `@boardgame-studio/*` names and versions, from CI with trusted publishing. This is a published core, not an announced product. The rest of this record still holds.
- **The Studio stays in the core repository.** A separate repository would have needed a package only to carry the built UI to the CLI, and the Studio, the CLI and `studio-protocol` change together. If the Studio ever moves out, the CLI and the local server move with it.
