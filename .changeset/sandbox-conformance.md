---
'@boardgame-studio/runtime-sandbox': minor
---

`checkConformance` plays matches on a provider and on a reference, and fails when the bytes differ, when a second run on the same provider differs (data kept in module globals), or when a step fails `checkStepResult`. `createInProcessProvider` is the reference.
