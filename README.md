# Boardgame Studio

An open-source, TypeScript-first platform for building, simulating, playtesting, and hosting digital board games.

The project is in an early phase, and there is nothing to install yet. The full plan is in [board-game-platform-development-plan.md](board-game-platform-development-plan.md).

## Development

You need Node.js 24 and [pnpm](https://pnpm.io). The exact versions are in `.nvmrc` and `package.json`.

```sh
pnpm install
pnpm check # type-check, lint, and test
pnpm build # compile the packages to dist/
pnpm format # fix formatting and simple lint problems
```

Applications live in `apps/`, libraries in `packages/`, and shared configuration in `tooling/`. A new package also needs an entry in `tsconfig.json` and `tsconfig.build.json`.

## License

[MIT](LICENSE). See [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.
