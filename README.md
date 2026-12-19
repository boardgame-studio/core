# Boardgame Studio

An open-source, TypeScript-first platform for building, simulating, playtesting, and hosting digital board games.

The project is in an early phase, and there is nothing to install yet. Start with the [architecture](docs/ARCHITECTURE.md). The roadmap is in the [development plan](board-game-platform-development-plan.md).

## Development

You need Node.js 24 and [pnpm](https://pnpm.io). The exact versions are in `.nvmrc` and `package.json`.

```sh
pnpm install
pnpm playground # play the reference games in the browser
pnpm build && node packages/studio/cli/dist/main.js dev packages/game-examples/hearts # open a game like its developer
pnpm check # type-check, lint, check package boundaries, and test
pnpm build # compile the packages to dist/
pnpm test:template # test the game template outside this repository
pnpm format # fix formatting and simple lint problems
```

Before the first `pnpm check`, download the browser for the tests with `pnpm exec playwright install --only-shell chromium`.

To play on a phone in the same network, run `pnpm playground --host`, and open the address that it shows. Other devices in the network can then open the page too.

Applications live in `apps/`, libraries in `packages/`, plugins in `packages/plugins/`, the starting point for a new game in `templates/game/`, and shared configuration in `tooling/`. A new package also needs an entry in `tsconfig.json`, in `tsconfig.build.json`, and in `tooling/boundaries/layers.js`, which lists what each package may import.

## License

[MIT](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
