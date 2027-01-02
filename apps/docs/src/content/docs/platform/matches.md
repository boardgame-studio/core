---
title: Matches
description: Hosting, time limits, people who leave, spectators and chat.
---

This is what players of your game get. You have to program none of it.

## Host and join

Whoever starts a match is its host. Other people join with a link, from an invitation to a contact, or from the page of the game when the host opened the match to anyone. Bots take seats too, when the game [lists some](/guides/bots/#list-the-bots). A player can use any device with a browser, and come back after closing the page.

When your game lists [colors](/guides/game-folder/#colors-of-the-pieces), each player chooses one before the start.

## Time for each move

The host can give each move a time, from 15 seconds to 10 minutes. When it runs out, a random legal move is played. After three in a row, a bot takes the seat.

This needs the list of legal moves, so it works only for a game with [`getAvailableActions`](/guides/rules/#available-actions). [Time limits in your rules](/guides/rules/#time-limits) hold beside it.

## Leaving and breaks

- When someone leaves, the host lets a bot play on, or ends the match.
- A match closes after an hour without a move. For a slow match, the host can allow 1, 3 or 7 days.
- A match that never starts closes after 24 hours.

## Spectators

The host can let others watch. They see only what your rules give to [spectators](/guides/rules/#player-views). Without that part of the rules, nobody can watch your game.

## Chat

The players can write to each other beside the game, and spectators can read along. Nothing of it is saved.

## Learn to play

A build with [a tutorial](/guides/teaching/#a-tutorial) has the button **Learn to play** on the page of the game.

## When your code fails

Your rules and bots run in a sandbox, without internet and with limits for time and memory. A bot that breaks or takes too long gets a random legal move instead. A game that keeps hitting the limits is blocked until you upload a repaired build.
