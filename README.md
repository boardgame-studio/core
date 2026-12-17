# Boardgame Studio

An open-source, TypeScript-first platform for building, simulating, playtesting, and hosting digital board games.

The project is in an early phase, and there is nothing to install yet. Start with the [architecture](docs/ARCHITECTURE.md). The roadmap is in the [development plan](board-game-platform-development-plan.md).

## Development

You need Node.js 24 and [pnpm](https://pnpm.io). The exact versions are in `.nvmrc` and `package.json`.

```sh
pnpm install
pnpm check # type-check, lint, check package boundaries, and test
pnpm build # compile the packages to dist/
pnpm test:template # test the game template outside this repository
pnpm format # fix formatting and simple lint problems
```

Applications live in `apps/`, libraries in `packages/`, the starting point for a new game in `templates/game/`, and shared configuration in `tooling/`. A new package also needs an entry in `tsconfig.json`, in `tsconfig.build.json`, and in `tooling/boundaries/layers.js`, which lists what each package may import.

## License

[MIT](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
