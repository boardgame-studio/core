# @boardgame-studio/runtime-sandbox

The contract for running a game bundle's steps in a sandbox, without trusting it: the request and the result of one step, the limits, the code that runs inside the sandbox, and the checks that the trusted side makes before it commits. It knows no Cloudflare and no Node.js; providers implement it. The decision is [decisions/bundles.md](https://github.com/boardgame-studio/core/blob/main/docs/decisions/bundles.md).

It is part of [Boardgame Studio](https://github.com/boardgame-studio/core), a TypeScript framework for designing board games: rules as code, clients that draw them, and a Studio to play and test them on your own computer. Read more in [PACKAGES.md](https://github.com/boardgame-studio/core/blob/main/docs/PACKAGES.md).

All `@boardgame-studio` packages share one version. Install the same version of each.

MIT licence.
