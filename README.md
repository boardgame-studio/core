# Boardgame Studio

An open core for designing, simulating and playtesting digital board games on your own computer, in TypeScript. A hosted platform will be optional.

The project is in an early phase, and there is nothing to install yet. Start with the [architecture](docs/ARCHITECTURE.md). The plan is in the [roadmap](docs/ROADMAP.md).

## Development

You need Node.js 24 and [pnpm](https://pnpm.io). The exact versions are in `.nvmrc` and `package.json`.

```sh
pnpm install
pnpm check # type-check, lint, check package boundaries, and test
pnpm build # compile the packages to dist/
pnpm build:watch # keep dist/ current while you work
pnpm test:template # test the game template outside this repository
pnpm format # fix formatting and simple lint problems
```

Before the first `pnpm check`, download the browser for the tests with `pnpm exec playwright install --only-shell chromium`.

The games and the platform can use this checkout instead of the packages on npm, with `pnpm core:link` in their repositories. Keep `pnpm build:watch` running here: they load the packages from `dist/`. It watches the TypeScript of the packages only; after a change to the Studio's pages or the game template, run `pnpm build` again.

Applications live in `apps/`, libraries in `packages/`, plugins in `plugins/`, the starting point for a new game in `templates/game/`, and shared configuration in `tooling/`. [docs/PACKAGES.md](docs/PACKAGES.md) lists every package and what it is for. The example games in `games/` are a workspace of their own: they install the platform as packed packages, as a game outside this repository does. A new package also needs an entry in `tsconfig.json`, in `tsconfig.build.json`, and in `tooling/boundaries/layers.js`, which lists what each package may import. A new published package also needs its licence, a README and the fields that `tooling/packages.test.js` checks. [docs/RELEASING.md](docs/RELEASING.md) explains changesets and releases.

## License

[MIT](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
