# Contributing

Thank you for your interest in Boardgame Studio.

## What helps now

Bug reports, questions, and ideas are welcome as GitHub issues. For a bug, please include:

- what you did, and what you expected to happen
- what happened instead
- the platform version, and the seed and commands of the match if you have them

## Code contributions

We do not accept code contributions from outside the project yet. The core contracts still change often, and the terms for contributions are not decided. Please open an issue instead of a pull request.

You are free to fork and change the code under the [MIT License](LICENSE).

## How we work

This part is for the people who work on the project, and for their coding agents.

1. Every change starts with a GitHub issue in this repository, before the work starts. This includes small fixes, and problems found during other work.
2. The issue says why the change is needed, and how to see that it is done.
3. The pull request names its issues, for example with "Closes #140". GitHub closes them after the merge.
4. Each milestone is a stage of the plan, and an issue with the `epic` label groups its work as sub-issues. The direction behind the milestones is in [docs/ARCHITECTURE_DIRECTION.md](docs/ARCHITECTURE_DIRECTION.md).
5. CI runs `pnpm check` and `pnpm test:template` on every pull request. Run them on your machine first; `pnpm test:template` matters when a change touches the template, the CLI or anything a game installs. The reference games live in [boardgame-studio/games](https://github.com/boardgame-studio/games).
6. Decisions, known limits, and follow-ups are written in the issue. They are also written in `docs/` when users or developers need them.

Until 2026-12-20 the project was planned in Linear. References such as "MAL-12" in older commits, pull requests, ADRs and docs point to that tracker. Its open issues moved to GitHub issues, and each moved issue names the Linear issue it came from.
