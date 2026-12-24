# Bundles and the sandbox

## A host runs a bundle, and never a folder

`bgs build` turns the folder of a game into a **bundle**: one folder with everything that a host needs, without TypeScript, Vite, a package manager or the source. [BUNDLE.md](../BUNDLE.md) describes the format.

- `rules.js` is one module without imports. It has the rules, their packages and their own copy of the SDK, so games with different versions of the SDK run beside each other, and an update of a host never changes a published game.
- `bots.js` imports only `./rules.js`. `metrics.js` is a module of its own, and has no effect on a match.
- **Rules and bots use only the globals of ECMAScript.** The build refuses Node.js, the browser, the network and the clock, also in dependencies. So a designer finds out on their own computer, and not after an upload.
- **The content hash names a bundle.** It covers the whole manifest, which has the hash of every file. The same sources give the same bytes. A bundle never changes, so it can be kept in a cache for ever.
- **Everything is written out in the manifest,** so a host never needs to know the standard places of a folder.
- `bgs build` loads the bundle and plays a match with it, as a host does. The Studio can open a bundle as it opens a folder.

## The sandbox

A host must not trust a bundle. It may loop forever, return something huge, keep data from one match for another, or look for the network and secrets. It may not even come from `bgs build`.

- **Game code runs in a V8 isolate** with only the globals of ECMAScript: no network, files, environment, timers or clock. `runtime-sandbox` is the contract, with no types of Node.js or of any cloud. A provider implements it: `runtime-sandbox-node` with worker threads, and the hosted platform with isolates of its cloud.
- **One call for each step.** The engine is inside, together with the rules and the bots. In goes the saved match with a command, and out comes the new saved match with an update for each player, or a refusal.
- **The host checks every result** with `checkStepResult` before it keeps it: the format, a revision that is one higher, the sizes, and no unknown fields. The host never imports game code.
- **One isolate for each bundle, and nothing kept in it.** Everything that a step needs comes with the call, so an isolate can go away at any moment. Data in globals can live from one step to the next. We accept that: the conformance suite fails a game that depends on it, and an isolate for each match costs many times more than the match.
- **Limits for each step** (`ExecutionLimits`): CPU time, the size of what goes in and comes out, depth, events, and moves of bots. The defaults suit the reference games, and a host may set lower ones.
- **A step that fails changes nothing.** The match stays at its last revision. The codes are `EXECUTION_TIMEOUT`, `EXECUTION_LIMIT`, `EXECUTION_ERROR` and `INVALID_RESULT`.
- **A bot that fails does not stop a match.** The host can ask for a random legal move in its place, which does not run the bot's code.
- Every provider passes the same tests: `checkConformance`, and hostile bundles that try to break out.

A worker thread is a light sandbox, because it shares the process with its host. Use `runtime-sandbox-node` for games that you mostly trust.

The saved match carries its whole history, so a step costs more as a match gets longer. At the end of a game of Hearts it has 150 KB. The limit for the input is the guard for now.

## What we chose not to do

- **Installing the source on a server:** a package manager and TypeScript for every game, with the network open.
- **Rules that use the SDK of the host:** smaller bundles, but an update of the host could change a published game.
- **WebAssembly with an engine of its own:** strong isolation, but many times slower, and a second engine that must behave exactly like V8.
- **A container or a small virtual machine for each match:** starting one takes far longer than a step. They are for tools, such as builds and tests.
- **A call for each function of the rules:** a step would cross the border many times.
