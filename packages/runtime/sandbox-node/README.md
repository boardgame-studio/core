# @boardgame-studio/runtime-sandbox-node

Runs a game bundle's steps in a Node.js worker thread, for local and self-hosted servers. It implements the contract of `@boardgame-studio/runtime-sandbox`: a deadline that stops the worker, size limits, and no environment variables, network or file system for the bundle. The decision is [decisions/bundles.md](https://github.com/boardgame-studio/core/blob/main/docs/decisions/bundles.md).

A worker thread is a light sandbox: it shares the process with the host. Use it for code you mostly trust, such as your own games. The hosted platform runs bundles in Cloudflare's isolates instead.

It is part of [Boardgame Studio](https://github.com/boardgame-studio/core), a TypeScript framework for designing board games: rules as code, clients that draw them, and a Studio to play and test them on your own computer. Read more in [PACKAGES.md](https://github.com/boardgame-studio/core/blob/main/docs/PACKAGES.md).

All `@boardgame-studio` packages share one version. Install the same version of each.

MIT licence.
