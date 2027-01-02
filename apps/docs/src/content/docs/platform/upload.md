---
title: Upload a game
description: An account, an upload key, and the two ways to send a build.
---

On [Cardboard Games](https://cardboardgames.dev) you play your game with other people, on any device with a browser. Making and testing a game on your own computer needs no account.

:::note
Uploading is not open to everyone yet. A new account can play games and test those of others, and we switch uploading on for each account by hand. **Your plan**, on the [settings page](https://cardboardgames.dev/settings), says whether yours can upload.
:::

## What the platform gets

An upload sends the finished **build**: the rules, the bots and the clients as a browser runs them, with their pictures and sounds. Your source code stays on your computer, so keep your own copies of it. Beside the build goes `analytics.json`, if you have one, because it chooses your charts.

A build that you upload is visible only to you. It reaches players when you [release it](/platform/releases/).

## In the browser

1. Run `pnpm exec bgs build` in the folder of your game.
2. On the website, open **Projects** and upload the first build there. For a game that is there already, open its page **Builds**.
3. Choose the folder of your project, the one with `game.json`. The page finds the build in it, and says when your files are newer than the build.

## From the terminal

1. Open **Settings** on the website and make an **upload key** that may upload builds. You see the key only once.
2. Give it to the command line, which asks for it:

   ```sh
   pnpm exec bgs login --upload-key
   ```

3. Build and upload:

   ```sh
   pnpm exec bgs build --upload
   ```

An upload key can add builds and results, and nothing else. It cannot release, read or delete anything. If you lose one, revoke it on the settings page. On a build server, set it as the variable `BGS_UPLOAD_KEY`.

[The command line](/guides/command-line/#upload-builds-and-results) has all the options.

## When an upload is refused

| Reason                                        | What to do                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| The version is there already                  | Each version can be uploaded once. Build again with a new one                               |
| The change needs a bigger version             | [Which changes do](/guides/command-line/#build-a-bundle), such as another number of players |
| The build is too big, or has too many files   | Make pictures and sounds smaller. [Limits](/platform/limits/) has the numbers               |
| The game does not start                       | Play it with `bgs dev .bgs/<version>/build`, which opens the build itself                   |
| Your account has reached a limit, or its plan | The message says which. Deleting a build or a project makes room at once                    |
