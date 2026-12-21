# 14. Running game bundles in a sandbox: one step per call, behind execution providers

- Status: Proposed
- Date: 2026-12-21
- Builds on: [ADR 11](0011-open-core.md), [ADR 13](0013-game-bundle.md)

## Context

[ADR 11](0011-open-core.md) lets designers publish games to the platform, and [ADR 13](0013-game-bundle.md) says what they publish: a bundle whose `rules.js` and `agents.js` are ES modules with no imports. The platform must run that code for every match, and it cannot trust it. A bundle can be broken by mistake or written to do harm:

- it can loop forever, in `transition` or in an agent;
- it can return a huge state, a deep object or thousands of events;
- it can keep data in module globals and read another match's data from them;
- it can try to reach the network, the file system or the host's secrets.

`bgs build` already refuses imports of Node.js, the DOM and the network, and the globals of a browser and of the clock (#144 of the old repository). That check is the first line, and it runs on the designer's computer. A bundle uploaded to the platform may not have been built by our tools at all, so the platform needs a second line that does not depend on the bundle's honesty.

The owner chose Cloudflare for the hosted platform on 2026-12-20. Self-hosting must keep working without it, so the core cannot learn Cloudflare's types.

## Decision

### Isolation: V8 isolates

Game code runs in a V8 isolate with nothing but the globals of ECMAScript:

- **hosted:** a Cloudflare Dynamic Worker, loaded through the Worker Loader binding (platform#6);
- **locally and self-hosted:** a Node.js worker thread with no network, file system or environment, started by the local Node provider (#59).

The isolate gets no network (outbound fetch is off), no bindings except the step call, no timers and no clock. Randomness comes only from the saved session, as it does today.

### What runs inside: one call per step

The isolate holds `core-engine` together with the bundle's `rules.js` and `agents.js`. The trusted side makes **one call per step**, not one call per rules function:

- **in:** the saved session in the format of `core-engine` (`boardgame-studio/match`, version 1), the command with its player, `commandId` and `expectedRevision`, and the seats that server agents play;
- **out:** the new saved session and one protocol v2 update per player, or a refusal.

A step that gives turns to server agents runs them inside the same call, up to the limits below, so a match does not cross the boundary once per agent move.

The trusted match actor (the Durable Object when hosted, `runtime-server` when self-hosted) never imports game code. Before it commits, it checks every result with `checkStepResult` (#57): the format version, a revision one higher than before, the sizes, and no unknown fields. A result that fails is not committed.

### The contract: `runtime-sandbox`

A new open package, `runtime-sandbox`, holds the contract (#57):

- `GameExecutionProvider`, with `step(bundle, request, limits)` → result;
- the schemas of a step request and a step result;
- `ExecutionLimits`;
- `checkStepResult`.

It has no Cloudflare and no Node.js types. Every provider passes the same conformance suite (#58): byte-identical saved sessions and updates for the reference games, the same results from a fresh isolate and a reused one, and the same codes for refusals and errors.

### Isolate identity: one per bundle

An isolate is named by the bundle's `contentHash` plus the runtime version, never by the request. It keeps no match state: everything a step needs comes in the request. So an isolate may be evicted at any moment, and a match continues in a new one.

Module globals can still live between two steps in the same isolate. The conformance suite runs every step in a fresh isolate and a reused one, and the hostile fixtures (#60) try to leak data between matches through globals. A game that only works with state in globals fails the suite. An isolate per match is the fallback, if the benchmark (platform#1) shows the cost is small, or if a leak is found that the suite cannot rule out.

### Limits

Each step runs under `ExecutionLimits`, with defaults in `runtime-sandbox` and a ceiling set by the platform:

| Limit               | What it bounds                                                   |
| ------------------- | ---------------------------------------------------------------- |
| CPU time            | the whole step, rules and server agents together                 |
| Input bytes         | the saved session and the command                                |
| Output bytes        | the new saved session and all updates                            |
| Depth               | the nesting of any value in the result                           |
| Events              | per step                                                         |
| Agent time and runs | per agent move, as the agent budget of M3.6 already does locally |

The saved session carries the whole history, so it grows with the match. The input limit is the guard for now. A later version of the request may send the position without the history, because the engine restores a session from `state` and `random` alone, and keep the history in the actor.

### Failure

A step that fails ends in one of these codes, and nothing is committed:

- `EXECUTION_TIMEOUT`: the CPU deadline passed, and the isolate was stopped;
- `EXECUTION_LIMIT`: a size, depth or event limit was passed;
- `EXECUTION_ERROR`: the game code threw, with the message for the designer;
- `INVALID_RESULT`: `checkStepResult` refused the result.

The player sees that the move could not be made, the match stays at its last revision, and the designer finds the code and the message in the match's log. A bundle that fails repeatedly can be stopped for new matches by the platform. That is a platform policy, not part of this contract.

### What does not run in an isolate

- **Containers** (Cloudflare Sandbox SDK) are for tool workloads only: the AI agent's workspaces in M7, and large simulations. They never run a live match, because they start too slowly and cost too much per step.
- **Clients** run in the player's browser, in the game page's own origin (ADR 6). They are not part of this decision.

### Later, not now

- **gVisor** is the option for a self-hosted cloud that wants stronger isolation than worker threads.
- **Workers for Platforms** waits until games need their own endpoints.

## Consequences

- The platform runs any game without trusting it, and without Node.js, a package manager or the game's source.
- Locally, the Node provider runs the same contract, so a bundle that passes `bgs build` and the conformance suite behaves the same on a designer's computer and in the cloud.
- A step costs one call and one copy of the saved session in each direction. Long matches cost more per step until the request stops carrying the history.
- Games cannot keep anything between steps except in the saved session. Any game written with the SDK already works this way.
- The core gains one open package, `runtime-sandbox`, and stays free of Cloudflare.
- Server agents must finish within the step's budget. The ISMCTS agent already stops at its time limit.

## Alternatives considered

- **WebAssembly** (a JavaScript engine compiled to Wasm, such as QuickJS). Strong isolation and exact fuel limits, but games would run many times slower, and every game would need a second engine that behaves exactly like V8.
- **Micro-VMs** (Firecracker) or containers for every match. The strongest isolation, but each start takes far longer than a step, and the cost per match is much higher.
- **One call per rules function** (`transition`, `getPlayerView`, … each across the boundary). It needs no engine inside the isolate, but a step would cross the boundary many times, and the trusted side would run the engine on values that game code made.
- **Running game code in the match actor** with only the build checks. Cheap, but one hostile bundle could read every match on the same machine.
- **An isolate per match by default.** It closes the globals question completely, at the price of many more isolate creations. The benchmark decides whether it is needed.
