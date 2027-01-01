# Releasing the core packages

The core publishes its packages under `@boardgame-studio` to **npm**, which designers use, and to **GitHub Packages**. Both get the same names and versions. `tooling/packages.test.js` lists what each package must carry.

## One version for all

All published packages share one version, a fixed group of [Changesets](https://changesets.dev). `game.json` names that version in `platform`. A designer installs the same version of each package, and `bgs create` writes it.

## Recording a change

A pull request that changes a published package adds a changeset:

```sh
pnpm changeset
```

It names the kind of change: `patch`, `minor` or `major` (while the version starts with 0, `minor` is a breaking change). Its text goes into the changelog.

`studio-pages` is private and gets a changeset all the same, because it is released as a file.

## The prerelease channel

The core is in the prerelease mode `next` (`.changeset/pre.json`), so versions look like `0.1.0-next.3` and install with `@next`. Leaving it is a decision of the owner: `pnpm changeset pre exit`.

## How a release happens

The workflow `.github/workflows/release.yml` runs only in `boardgame-studio/core`:

1. On `main`, it opens or updates the pull request "Version the core packages" from the changesets.
2. Merging that pull request publishes the new versions: first to npm, with trusted publishing and provenance, then the same versions to GitHub Packages. npm can need some minutes to show them.
3. The same workflow builds `studio-pages` and puts it on GitHub as the file of the release `studio-pages-v<version>`. The Studio and the website install that file. When this step fails, run the workflow again: it makes the release that is missing.

No npm token lives in the repository or on a developer's machine.

## A new package

npm needs a package to exist before it can trust a workflow to publish it. So the owner publishes the first version of a new package from their own machine, after `npm login`. Then they set up trusted publishing for it on npm, with the repository `boardgame-studio/core` and the workflow `release.yml`, and run the workflow again.
