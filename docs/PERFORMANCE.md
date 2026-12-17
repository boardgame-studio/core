# Performance

A game must feel immediate, also on a phone and also with a large board. This document contains the
limits and what we measured. The benchmark is `packages/renderer-pixi/test/browser/performance.test.ts`.

## The budget

| What                                       | Goal   | Test fails at | Measured |
| ------------------------------------------ | ------ | ------------- | -------- |
| The first picture of a model               | 250 ms | 5000 ms       | 85 ms    |
| A new model, until it is ready to be drawn | 50 ms  | 500 ms        | 16 ms    |
| A movement of the pointer                  | 8 ms   | 100 ms        | 2 ms     |
| A step of the mouse wheel                  | 16 ms  | 250 ms        | 5 ms     |
| Drawing a frame, on average                | 16 ms  | 100 ms        | 12 ms    |

All numbers are for a board with 4000 nodes, which is more than 50 times a reference game. They were
measured on 2026-12-17 on one Mac, in headless Chromium without a graphics card. A real browser
draws faster, and a phone is slower. Nothing was measured on a phone yet.

The tests fail only far above the goal, because shared computers in CI are slow and irregular. A
failure therefore means a real mistake, such as work that grows with the square of the node count. To
see the current numbers, run:

```sh
pnpm exec vitest run --project browser performance --reporter=verbose
```

## Memory

After five rounds, a test mounts and destroys a renderer with a Hearts table 20 more times. The number
of event listeners and page elements stays the same. The memory grows by about 10 KB for each renderer.
PixiJS alone, without our code, grows by the same amount, so this is not ours to fix. An application
would need 100,000 renderers to lose 1 GB.

## During development

`renderer.getStats()` returns the times of the last frames, the number of nodes, and the number of
textures. Good to know:

- `frameTime` is the work of the processor. The graphics card works longer, but the browser does not
  say how long.
- Each text has its own texture. Many different texts cost more than many shapes.
- Nothing is drawn while nothing changes.
