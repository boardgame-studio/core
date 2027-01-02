---
title: Replays and analytics
description: Watch matches again, and see what they say about your game.
---

These pages of a project are only for you, its owner. Whoever had a seat in a playtest can also watch that playtest again.

## Replays

**Replays** has your playtests, those of your playtesters, and every finished match. Open one to go through it move by move. Below the match are its controls, the moves of each player, and graphs of what your game [measures](/guides/metrics/).

In a normal match you see "Player 1" and no usernames. Nobody sees a replay before the match is over.

You can also open the file of a match, for example one that you saved in the Studio.

## Analytics

**Analytics** shows how the matches went: who won, how long they took, and how the bots did, for each build. Matches of people count, against others and against bots. Your file [`analytics.json`](/guides/metrics/#simulations-and-their-charts) chooses the charts, and uploading the same build again brings a new choice of them.

## Simulation Lab

Bots play their many matches on your computer. Then you upload the result, and compare it with other results and with matches of real people:

```sh
pnpm exec bgs build --upload
pnpm exec bgs simulate --matches 5000 --upload
```

The first line matters, because a result belongs to a build that is on the platform. The upload key has to allow results of simulations.
