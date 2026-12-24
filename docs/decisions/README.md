# Decisions

What was decided for the core, why, and what we chose not to do. Each document covers one topic and says only what holds today.

| Document                  | What it decides                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [Open core](open-core.md) | The repositories, what is open, the contracts between the repositories, and how each of them may change              |
| [Rules](rules.md)         | The SDK and the engine, determinism, and what a player may receive                                                   |
| [Clients](clients.md)     | The boundary between the core of a game and what shows it, the renderer protocol, and code that clients share        |
| [Projects](projects.md)   | A game is a folder with standard places; plugins; the Studio and the page of the game; the layout of this repository |
| [Bundles](bundles.md)     | What `bgs build` writes, and how a host runs it in a sandbox                                                         |
| [Reports](reports.md)     | One report for each match, and the metrics of a game                                                                 |

To change a decision, change its document in the same pull request as the code, and say in the pull request what was decided before. The project owner approves it by merging. Git keeps the old text.

Until 2026-12-24 each decision was a numbered record (ADR 1 to 23), and older commits, issues and changelogs name those numbers. They are in the git history, under `docs/ADR`:

| Records            | Now in                    |
| ------------------ | ------------------------- |
| ADR 1, 2, 4        | [Rules](rules.md)         |
| ADR 3, 8, 10, 12   | [Clients](clients.md)     |
| ADR 5, 6, 7, 9, 23 | [Projects](projects.md)   |
| ADR 11, 16         | [Open core](open-core.md) |
| ADR 13, 14         | [Bundles](bundles.md)     |
| ADR 21             | [Reports](reports.md)     |

ADR 15, 17 to 20, 22 and 24 were about the hosted platform, and are not in this repository.
