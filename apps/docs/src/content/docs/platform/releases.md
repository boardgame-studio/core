---
title: Builds and releases
description: Versions, the current release, labels, and who can see a game.
---

A **build** is one version of your game on the platform. It never changes. A **release** is the build that players get.

## Release a build

Open your project and its page **Builds**. Each build there has the button **Release**.

- A game needs a **cover** first, because players choose a game by its picture. Put it into your project as `client/assets/cover.png`, or add it on the page **Overview**. A wide picture works best, at most 2 MB.
- A game has one current release, or none. New matches use it right away.
- A match keeps the build that it started with, so a release never changes a match that is being played.
- You can release an earlier build again, for example when the new one has a mistake.
- **Take down** leaves the game without a release. Nobody can start a match then, and the build stays.

Playtest a build before you release it. The button **Playtest** is beside it.

## Versions

Each build has a version, such as `0.3.0`. `bgs build` asks for it, and suggests the one that fits your change. Some changes need a bigger step, because they break with the version before: [the list](/guides/command-line/#build-a-bundle).

You can label a build **alpha** or **beta**. Players see the label beside the version. It changes nothing else, and you can remove it at any time.

## Who can see a game

A new game is private. You change that on the page **Overview** of the project, under **Who can see it**:

| Choice                   | Who finds it                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| Only you and playtesters | You, and the people in your [groups of playtesters](/platform/playtests/#groups-of-playtesters) |
| Anyone with the link     | Whoever has the address of its page. It is on no list                                           |
| Everyone                 | It is in the list of games, and on your page                                                    |

Others always get only the release. You can still invite anyone to a single match, also of a private game.

On the same page you choose the cover, the view that matches open in, and the **time for each move** that a new match begins with. Without your choice that is 30 seconds. Players can still change it for their match.

The name, the description and the tags come from `game.json`, and [the rules for the players](/guides/teaching/#rules-for-the-players) from your project, so a change of them needs a new build.

## Delete

You can delete builds, results, playtests and whole projects. Each question says what goes with it: a build takes its matches, replays and numbers along. That cannot be undone, and your files on your computer stay.

Take the current release down before you delete it. Nothing goes while other people play it.
