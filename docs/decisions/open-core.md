# Open core

## What is open

| Repository | Licence   | What it holds                                                                                                                              |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| core       | Open, MIT | The SDK, the engine, the runtimes, the protocols, the client kits, the testkits, the plugins, the CLI, the page of a game and the template |
| studio     | Open, MIT | The app in which a designer makes a game on their own computer                                                                             |
| games      | Open, MIT | The reference games, built from the published core like any designer's game                                                                |
| platform   | Closed    | Accounts, namespaces, hosted matches, replays, and the reports of matches and simulations                                                  |

- **Everything that one designer needs on their own computer is open:** designing, testing, simulating and playing locally. It needs no account.
- **Everything that needs accounts, shared storage or our compute is the platform.**
- The open core is never weakened to sell the platform. The platform depends on the core like any other user, and the core never depends on the platform.
- **The core knows no users.** It knows a game by its `id` and the version of its rules, and players only as seats (`p1`, `p2`, …). Accounts, namespaces and tiers are the platform's.
- **The Studio is an app of its own.** It uses `bgs` as any other program could, and has no way into the engine that others do not have. The Studio in the browser (`bgs studio` and `bgs dev`) stays here for people who work in a terminal, and both show the same page around a game, `studio-pages`.
- **npm is for people who make games.** What only our own programs share is not a package there (#280). The look is the design system in the repository of the Studio, and the core and the website install the file of its GitHub release. It knows nothing of the core, so the two do not depend on each other in a circle.
- **The source of a game stays with its designer.** The platform gets finished bundles, and results of simulations for them.
- **The packages are on npm and GitHub Packages,** published from CI with trusted publishing. This is a published core, and not an announced product.
- **Your own keys.** Locally, a designer uses their own API keys. Settings and keys are in `~/.boardgame-studio`, and never in the folder of a game or on its page.

## The contracts, and how each may change

These cross the border between repositories, so each has a version.

| Contract                                  | Version              | Who must read which versions                                                                            |
| ----------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------- |
| The SDK and all other packages            | One semantic version | `platform` in `game.json` names the range that a game works with                                        |
| What the Studio asks of `bgs`             | A whole number       | The same on both sides, until the first public release. The app says which side to update               |
| Game bundle                               | `bundleVersion`      | A host runs every version that it ever accepted, because published games and their matches live on      |
| Renderer protocol                         | A whole number       | The host and the client speak the same one. A host refuses another, and the Studio explains how to move |
| Sandbox contract                          | A whole number       | The runtime and the host that calls it are built from the same version of the core                      |
| `game.json`, `plugin.json`                | `manifestVersion`    | Every version so far. A new version may move the meaning of a field, and an old file keeps its meaning  |
| Saved matches, match reports, simulations | A format version     | Every version that was ever written, because they are records                                           |

- **Packages share one version.** While it starts with 0, a minor version may break things, and a patch may not. A breaking change has a changeset that says what to do. From 1.0, semantic versioning holds strictly.
- **The public API** of a package is what its `exports` reach. Everything else may change in any version.
- **Formats and protocols** have whole numbers that grow only with a breaking change. A new field that readers may ignore is not one. A reader refuses a version that it does not know, and names both versions and what to do.
- **The two versions of a game** are the designer's. The whole number `version` in the rules decides whether a saved match can continue. `version` in `game.json`, such as `1.2.0`, is for people: it names a build and says how large a change is.

## What we chose not to do

- **The Studio in this repository:** that was the decision until December 2026. Its pages come with the CLI, so every game has a Studio of its own version, and people who never use a terminal cannot start it.
- **Making games on the platform:** an editor, a store for the source, and builds. It repeated the tools on a computer, and asked designers to give us their code.
- **One repository with the platform:** the core could start to depend on closed code without anyone noticing.
- **A platform that others host themselves:** it would need accounts, sandboxes and billing in a form that others can run, long before we know what the platform is.
- **A version for each package:** more precise, but a designer would need a table of versions that work together.
- **Reading only the newest version of a format:** published games and saved matches would stop working after an update.
