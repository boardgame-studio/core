---
'@boardgame-studio/runtime-sandbox-node': minor
---

A new package that runs a game bundle's steps in Node.js worker threads (ADR 14): one worker per bundle or a fresh one per step, a deadline that stops it, size limits, and no imports, environment variables or network globals for the bundle.
