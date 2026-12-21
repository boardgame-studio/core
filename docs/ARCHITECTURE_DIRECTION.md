# Architecture direction: open core, local Studio, platform

Status: direction agreed by the project owner on 2026-12-20. It replaces the earlier review, which assumed a first public release at M4. Keep it up to date when a decision changes; the work itself is planned in GitHub issues, by milestone.

Each proposal names a milestone:

- **M3.6:** open core, ready to split;
- **M3.7:** separate repositories;
- **M4:** local simulations;
- **M5:** platform alpha;
- **M5.5:** subscriptions;
- **M6+:** AI.

## 1. The direction

The decisions of the owner, on 2026-12-20:

- **No public release any time soon.** Nothing is announced. (Since the ADR 11 amendment, the core packages are published to npm, without a launch.) The plan's "first public release" work moves out of M4.
- **Several repositories:**
  - **core** (open source, MIT): the SDK, engine, runtimes, protocols, client kits, testkits, plugins, CLI, the Studio UI, game page and template;
  - **games**: the reference games, built from the published core like any designer's game;
  - **platform** (closed): the backend, meaning the API gateway, accounts, namespaces, the game registry, hosted matches, simulations, subscriptions and managed AI.
- **The Studio runs locally.** Signing in to the platform is optional. It adds publishing, hosted playtests and managed services. Nothing local needs an account.
- **The platform runs designer code in a sandbox.** Any designer can publish a game to their namespace, and the platform runs its rules and agents in isolation.
- **Packages are published** (changed on 2026-12-20, ADR 11 amendment): versioned core packages go to npm and GitHub Packages, and the open repositories are public in the organization `boardgame-studio`. The other repositories pin versions, as an outside user would.
- **Designers bring their own keys locally.** A designer uses their own API keys for AI agents on their own computer. The platform sells convenience: hosting, compute, managed keys and collaboration.
- **Planning moves to GitHub issues** in this repository, with these milestones:
  1. M3.6 makes the core ready to split.
  2. M3.7 splits the repositories.
  3. M3.8 (formerly M3.5) builds two more games from the published core.
  4. M4 runs simulations locally.
  5. M5 is the platform alpha.
  6. M5.5 adds subscriptions.
  7. M6 to M8 add AI.

### The rule for the open-core boundary

**Everything one designer needs on their own computer is open.** That includes designing, testing, simulating, playing locally and playing on the local network.

**Everything that needs accounts, shared storage or our compute is the platform.** That includes namespaces, visibility, hosted matches, hosted simulations, managed AI keys and billing.

The open core must never be weakened to sell the platform. The platform depends on the core like any other user. The core never depends on the platform.

## 2. The target architecture

### Repositories and what they hold

- **core:**
  - `sdk`;
  - `core-engine`, `core-testkit`;
  - `runtime-headless`, `runtime-local`, `runtime-batch` (new, M4) and `runtime-server` (new, open, M5);
  - `renderer-protocol` and the kits for DOM, Pixi and the terminal;
  - `renderer-testkit`;
  - the plugins;
  - `studio-protocol` (the API of the local server);
  - `studio-project` (new: the model of a game project);
  - the CLI `bgs`: create, dev, play, build, simulate, and later publish;
  - the game page and the template.
- **The Studio UI** stays in core, next to the CLI that serves it (#151). It talks to the local server through `studio-protocol`. When the user is signed in, it also talks to the platform through the open platform API contract.
- **games:** the reference games. They install the core from the registry, and they are the test of "an outside designer can build a game".
- **platform (closed):**
  - the API gateway;
  - identity (accounts, usernames, sessions);
  - namespaces and the catalog;
  - the game registry (stored game bundles and assets);
  - the match service (`runtime-server` in sandboxes);
  - simulation workers (`runtime-batch` in sandboxes);
  - entitlements and billing;
  - the AI gateway.

### The contracts between repositories

Each of these contracts is versioned and tested. A change to one of them is a change across repositories:

1. **The Game SDK.** It follows semver, and `platform` in `game.json` names the range.
2. **The game bundle** (new). It is the output of `bgs build`: the manifest, the rules bundled for a sandbox, the agents, the built clients, the assets and a content hash. The platform stores and runs only bundles, never source folders.
3. **The renderer protocol** between a client and its host. It stays the same locally and hosted.
4. **The local server API** (`studio-protocol`), between the Studio and the local server. Its resources should match the platform's resources (games, matches, saves, jobs and simulations, AI), so that the Studio has one way of working.
5. **The platform API contract.** It is an open package of schemas that the platform implements. The Studio and the CLI use it to sign in and publish. The implementation stays closed.
6. **The data formats:** saved matches, simulation reports and the game manifest.

### Identity and tenancy

- The core knows a game by its `id` and its rules `version`. It knows players only as seats (`p1`, `p2`, …). The core never learns about users, namespaces or tiers.
- The platform names a published game `owner/game@bundleVersion`. It maps accounts to seats when a match starts. ADR 4 already says that a player's identity comes from the authenticated session, never from a command.
- Visibility, entitlements and tiers live only in the platform:
  - visibility per game: private, unlisted, shared with users or groups, or public;
  - tiers as sets of capabilities, such as gamer, playtester and designer.

## 3. What is strong, and stays

- **The core is independent.** The SDK, the engine and the core of a game know no browser and no client. `bgs play` runs the same cores in Node.js, which is what a sandbox on the platform needs.
- **Privacy by construction.** A client receives only views and filtered events. This is the property a multi-tenant host needs most, and it is already tested by `checkPrivacy`, `checkGame` and `shuffleHidden`.
- **Determinism.** Seeds, the history and saved matches make every match reproducible. Hosted replays, simulations on many workers, and disputes about a hosted match all build on it.
- **Separate origins for game pages** (ADR 6). Running untrusted game code in its own origin is already the model locally, and the platform continues it.
- **Boundaries enforced by tools:** dependency-cruiser, strict pnpm dependencies, the determinism lint rule, and `games/` as its own workspace that uses packed packages. The games workspace already behaves like a separate repository, which makes M3.7 smaller.

## 4. Findings and proposals

### 4.1 Match hosting is written three times, and the server would be the fourth copy (M3.6)

**Finding.** Three places turn a match into what one player's client receives:

- `LocalRuntime.createUpdate`;
- the replay table of the game page;
- `getPlayerUpdates` of the testkit.

Agents are found by duck typing in two places: `game-page/src/agents.ts` and `studio-cli/src/play/play-game.ts`. `runtime-server` (M5) and `runtime-batch` (M4) need the same projection and the same agent loop.

**Proposal.**

- Add one projection in `core-engine` that builds what one player receives, and use it everywhere.
- Move `isAgent`/`findAgents` to the SDK.
- Split `LocalRuntime` into a **match loop**, which handles agents, time limits and the wait for `shown`, and a **one-device policy**, which handles who looks at the screen.
- The loop becomes the base of `runtime-batch` and `runtime-server`.
- Add unit tests for the game page's match and replay tables, which have none today.

### 4.2 Renderer protocol version 2 (M3.6)

**Finding.** The protocol has no command IDs. Its `deadline` uses the clock of each device. Nothing marks a command as pending, and no rule says that an update must be drawable from `view` alone. A hosted match needs all four.

**Proposal.** Write an ADR, then version 2:

- `commandId` in `SendCommand`, echoed in a refusal and in the next update;
- `remainingMs` instead of `deadline`;
- a pending state;
- a written rule that every update is a full snapshot.

Update all 16 clients together, while all of them are still in one repository. This is the last cheap moment: after M3.7, a change to the protocol is a change across repositories.

**Done in #140** (ADR 12): protocol version 2, with command IDs, `remainingMs`, `session.pending`, and the snapshot check in `checkRenderer`. All 16 clients pass it; announcements for screen readers may describe events.

### 4.3 No game bundle: the platform has nothing to store or run (M3.6)

**Finding.** A game exists only as a source folder. The dev server and `bgs play` load it through Vite. The platform needs one artifact that:

- has a version and a hash;
- runs in a sandbox without Vite, Node.js or the DOM;
- carries its clients and assets.

**Proposal.**

- Add `bgs build`, which writes a game bundle:
  - `manifest.json` with the id, rules version, SDK range, plugins and their versions, and hashes;
  - `rules.js`: one ES module with the rules and the plugins' core levels, without imports;
  - `agents.js`;
  - the built clients and the assets.
- The local server can play a bundle as well as a folder, so the bundle is tested locally every day.
- The template test builds and plays a bundle.

**Done in M3.6** (ADR 13, #143): `bgs build` writes and checks a bundle, and plays a match with it. The local server opens a bundle as it opens a game folder. Every example game builds one in the local checks, and the template test plays one in the Studio. The format is in [BUNDLE.md](BUNDLE.md).

### 4.4 Game identity is not ready for namespaces (M3.6)

**Finding.**

- The id of a game lives only in `defineGame` in the rules code. `game.json` has no `id`.
- The Studio keys a game by that id, and its page host is `<id>.localhost`. Two games with the same id cannot be open together.
- On the platform, the same id will exist in many namespaces.

**Proposal.**

- Add `id` to `game.json` (manifest version 2), and check that it equals the rules' id. (Done in #141.)
- Let the local server key games by a unique local key, not by the bare id.
- Never put a namespace into the core. The platform adds `owner/` outside it.
- Saved matches keep `game.id` and `version`. The platform stores the namespace and the bundle hash next to them.

### 4.5 The rules must be safe to run in a sandbox (M3.6, then M5)

**Finding.**

- The determinism lint rule covers the code of a game, but not its dependencies.
- Nothing checks that the rules import nothing from Node.js or the DOM.
- `runtime-local` compiles with the DOM library.
- Agents (ISMCTS) can run for any length of time.

**Proposal.**

- Make `bgs build` refuse rules whose bundle needs Node.js, the DOM or the network.
- Compile `runtime-local` and the engine without the DOM library.
- Give agents a time and step budget through the runtime, not by trust.
- In the game page, run agents in a worker.
- Write the platform's ADR on sandboxing before M5. It covers the isolation technology, limits on CPU, memory and time, and no network access.

**Done in M3.6** (#144): runtime-local compiles without the DOM, agents have a time limit and think in a worker of the page, and `bgs build` refuses rules and agents, dependencies included, that import Node.js or use a global of a browser, of the network or of the clock. The ISMCTS agent no longer pauses with a timer.

**The sandbox itself is [ADR 14](ADR/0014-sandbox.md)** (M4.5): V8 isolates (Cloudflare Dynamic Workers when hosted, a worker thread locally), `core-engine` plus the bundle inside, one call per step behind the provider-neutral contract `runtime-sandbox`, limits on CPU, sizes and events, and no network, files, environment or timers.

### 4.6 Local settings and secrets: your own keys (M3.6)

**Finding.** The local server has no settings store, only `~/.boardgame-studio/library.json`. M6 needs API keys for AI, and a key must never reach a game page, which runs designer code.

**Proposal.**

- Add one settings file for the local server, with secrets in the system keychain where one exists.
- Only the local server calls AI providers, and it does so through an "AI" resource in `studio-protocol`. The platform offers the same resource with managed keys, so the Studio code is the same for your own keys and for a subscription.
- The Studio shows the settings for running games: port, network access, and agent limits.

**Done in #145:** `settings.json` and `.env` (mode 0600) in `~/.boardgame-studio`, read by `SettingsStore` of `studio-project`. On 2026-12-20 the owner chose an `.env` file over the system keychain. The Studio has a settings page, the start of a match carries the agent time limit, and `POST /api/ai/messages` of `studio-protocol` calls Anthropic through its SDK on the local server only. Network access stays as it is: the server answers only on this computer.

### 4.7 The CLI does too much; the project model needs its own package (M3.6)

**Finding.** `studio-cli` is the largest platform package, with 2,300 lines. It holds:

- the project reader and the library;
- two servers;
- saves and jobs;
- `create` and `play`;
- the build of the Studio UI pages (`build:pages`).

After the split, the Studio UI lives in another repository, and the batch runner and the platform also need the project model.

**Proposal.**

- Move `readProject`, plugins, clients and the library into `studio-project`.
- Keep `studio-cli` as commands and wiring.
- ~~The Studio repository publishes its built UI as a package.~~ The Studio stays in core (#151), so the CLI keeps building it in.

**Done in #146:** `studio-project` holds the project model, and the boundaries let only it use `semver` and read projects. The Studio stays in core (#151), so no UI package is needed.

### 4.8 Two loaders for the modules of a game (M3.6)

**Finding.** The game page (through a virtual Vite module) and `bgs play` (through Vite's module runner) each load and check the rules, agents and clients in their own way. #231 and the game bundle would add a third and a fourth way.

**Proposal.** Put one description of a loaded game in `studio-protocol`, with one checking function. Every loader produces it:

- the dev server;
- `bgs play`;
- the bundle loader;
- later, the platform.

**Done in #142:** `checkGame` and `checkRenderer` of `studio-protocol`, used by the game page and `bgs play`.

### 4.9 Simulations stay local in M4, but are written for the platform (M4)

**Proposal.**

- `runtime-batch` runs `playMatch` over seed sets in worker threads, with limits.
- It writes a report whose schema records the game id, the rules version, the bundle hash and the engine version.
- The CLI and the Studio only start runs and show reports.
- Later, the platform runs the same package in its sandboxed workers and stores the same reports.

### 4.10 Trust boundaries before anything leaves localhost (M5)

**Finding.** The local server trusts every request to `localhost` that has the right host header. That is right for one developer, and it is wrong for #230 (a phone on the same network) and for the platform.

**Proposal.**

- Write the platform's ADR, which covers:
  - authentication and sessions;
  - the gateway;
  - namespaces;
  - visibility checks;
  - limits;
  - auditing.
- For #230 in the open core, expose only the game page, with a one-time join code.

### 4.11 Smaller findings

- **Shared text for clients (M3.6, small).** `describeTurn` is copied between the DOM kit and the terminal kit. Move it to `renderer-protocol`. (Done in #147.)
- **Build and CI cost (M3.7).**
  - Lint needs a 6 GB heap.
  - The games job builds and packs the core again.
  - The split fixes most of this: each repository has its own CI, and the games install from the registry.
  - Until then, use the project service of typescript-eslint.
- **Contributions (M3.7).** The core and the Studio are open, and the platform is closed. Choose DCO or CLA before the first outside contribution, so that open code can also be used in the platform.

## 5. Outdated things to clean up

### In the repository (done in #138)

- `board-game-platform-development-plan.md`, which no longer matches the code or the ADRs:
  - sections 4.4–5.6 and phases 4–5 describe the presentation contract, the adapter and the scene renderer, which ADRs 8 and 10 removed;
  - section 9 describes the old repository structure;
  - line 1402 and section 17 describe a public release and a self-hosted product.
  - **Proposal:** move the plan to `docs/history/`, and replace it with a short roadmap that links the ADRs and this document.
- `docs/SDK_REVIEW.md` predates ADR 10 and plans "before the first public release". Move it to `docs/history/`.
- ADR 5 has a section "Before the first public release". Amend it under the new direction.
- The README says "an open-source platform for … hosting". Say instead: an open core for designing and testing on your own computer, with an optional hosted platform.
- Local leftovers on the development machine, not in git: `packages/scene/*` and `apps/playground` hold only build output and `node_modules`. Delete them locally.

### In the tracker (done on 2026-12-20)

- Planning moved from Linear to GitHub issues. Open Linear issues were moved, merged or skipped, and each moved issue names its Linear id.
- Issues made obsolete by ADRs 8 and 10, and the public-release issues, were cancelled in Linear before the move.
- Rewritten for the split: publishing to npm and GitHub Packages (#149), the compatibility policy (#150), the games repository (#152) and Studio–core compatibility (#153).
- Rewritten for the platform: the open `runtime-server` (#214) and the transport choice (#205), decided in the platform ADR (#197).

## 6. Issues

Each milestone has an epic whose sub-issues are its work, in order.

M3.6 – Open core, ready to split: epic #136.

1. #137 Plan the work in GitHub issues.
2. #138 ADR 11, and the retirement of outdated docs (section 5).
3. #139 One match host core (4.1).
4. #140 Renderer protocol version 2 (4.2).
5. #141 Game id in `game.json` (4.4).
6. #142 One loader for the modules of a game (4.8).
7. #143 `bgs build` and the game bundle (4.3).
8. #144 Rules safe for a sandbox (4.5).
9. #145 Local settings and secrets, and the AI resource (4.6).
10. #146 `studio-project`, and the CLI as a shell (4.7).
11. #147 Shared text helpers for clients (4.11).

M3.7 – Separate repositories: epic #148, with the registry (#149), the compatibility policy (#150), keeping the Studio in core (#151), the games repository (#152), Studio–core compatibility (#153), CI per repository (#154) and the contribution policy (#155).

M3.8 – Two more games: the engine epic #160, Playroom Clash #164 and Harvest Years #172.

M4 – Local simulations: epic #182. `runtime-batch` is #184 and #185, on the match host core.

M5 – Platform alpha: epic #196, with the platform ADR (#197), the sandbox ADR (#198), trust boundaries (#199), accounts and namespaces (#200), visibility (#201), the platform API contract (#202), sign-in and `bgs publish` (#203), tiers (#204), and the hosting issues #205–#214.

M6 to M8 – AI: epics #215, #221 and #226. Your own keys locally and managed keys on the platform are in #215 and #219.

## 7. The order

1. **M3.4 is done** (2026-12-20): the 3D client and two Studio fixes. The board graph plugin levels (#159) moved out, because they wait for a second game with a board of spaces and paths.
2. **Do the cheap clean-up and write the first ADRs.**
   - Clean up the repository (section 5).
   - Write ADR 11 (open core and repositories).
   - Write the protocol v2 ADR.
3. **M3.6, in this order:**
   1. match host core;
   2. protocol v2;
   3. game id;
   4. loader;
   5. game bundle;
   6. sandbox checks;
   7. settings and secrets;
   8. `studio-project`.
4. **M3.7:** registry, compatibility policy, then the Studio and games repositories.
5. **M3.8:** Playroom Clash and Harvest Years, in the games repository.
6. **M4:** local simulations on `runtime-batch`.
7. **M4.5:** sandboxed execution as a vertical slice: ADR 14 (sandbox) and ADR 15 (platform stack, in the platform repository), then `runtime-sandbox`, the conformance suite, the local Node provider and the hostile fixtures in the core, and the Cloudflare provider, bundle store and match Durable Object in the platform.
8. **M5:** accounts, namespaces and visibility, on the platform of M4.5, and the open `runtime-server`.
9. **M5.5, then M6 to M8.**

## 8. Open questions for later

- Is the games repository open source, like the core? (This document assumes yes.)
- What is the platform's stack, beyond TypeScript for services that run the engine? That covers the cloud provider, the database and the queue. _(The owner chose Cloudflare on 2026-12-20; ADR 15 in the platform repository records the rest.)_
- ~~Which sandbox technology fits: V8 isolates, WebAssembly, or micro-VMs?~~ V8 isolates, [ADR 14](ADR/0014-sandbox.md).
- How does the Studio UI ship? As a package that the CLI serves (the proposal), or as a desktop app later?
