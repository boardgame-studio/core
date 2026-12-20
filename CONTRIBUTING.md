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
5. Every change is checked on our own machines before it is merged; GitHub runs no CI for now (#240). Run `pnpm check`, and also `pnpm test:games` and `pnpm test:template` when a change touches the games, the template, the CLI or anything they install. The pull request says which checks passed.
6. Decisions, known limits, and follow-ups are written in the issue. They are also written in `docs/` when users or developers need them.

Until 2026-12-20 the project was planned in Linear. References such as "MAL-12" in older commits, pull requests, ADRs and docs point to that tracker. Its open issues moved to GitHub issues, and each moved issue names the Linear issue it came from.
