# Accessibility

Each client of a game decides how a player reads it and plays it, because the client owns the player's experience ([decisions/clients.md](decisions/clients.md)). The kits give a client the parts that make this easy. This document describes those parts, what a client must do, and what the platform does not do yet.

## A client in HTML

The page is the picture, so the browser and screen readers know every part of it. A client written with the DOM kit uses real elements:

- a `button` for everything that a player can use, with `aria-pressed` for a chosen thing, such as a marked card, and `aria-disabled` for a thing that cannot be used now. A disabled thing stays in the order of the keys, so that the keys can move across it;
- a group with a name, such as "Your hand" or "Board", around things that belong together;
- `describeTurn` for the line that says whose turn it is, or how the match ended;
- `createAnnouncer` for the moves of the other players, which a screen reader then says;
- an element with `role="alert"` for a command that the rules refused.

`connectMoves` lets a player drag a thing to a place, or choose the thing and then the place, with the pointer or with the keys.

## A client in Pixi

A canvas is one picture for the browser. A screen reader finds nothing in it, and the keyboard cannot reach anything in it. `createAccessLayer` of the Pixi kit puts invisible elements of the page above the canvas, one for each thing that a player can read or use. The client gives it a list of things after each change:

| Field        | Meaning                                                                 |
| ------------ | ----------------------------------------------------------------------- |
| `id`         | Names the thing. The focus follows it from change to change.            |
| `label`      | What a screen reader says, such as "Empty field, row 1, column 2".      |
| `bounds`     | Where it is on the screen, so that the focus ring is where the thing is |
| `isUsable`   | A thing that can be used becomes a button. Others are only read.        |
| `isPressed`  | A button that is chosen, such as a picked card                          |
| `isDisabled` | A button that cannot be used now. It stays in the order of the keys.    |

The pointer passes through the elements to the canvas. A click, Enter or Space on a button calls `onActivate` with its `id`, so the client handles the keys and the pointer with the same code.

## What a client must do

- Give every thing that a player can use a name that says what it is and what is on it, such as "Row 1, column 2, empty".
- Give a name to everything that a player must know, such as the number of seeds in a house.
- Never show something only with a color.
- Never put secret information into a name. A hidden card is "Hidden card".
- Say the moves of the other players, and whose turn it is.
- Respect the reduced-motion setting of the device: `prefers-reduced-motion` in CSS, or `prefersReducedMotion` of the Pixi kit. Pieces are then in their new place at once.

## Limits

- The clients were tested with automated tests of names, roles, focus, and keys. They were not tested with a real screen reader yet.
- Text on a Pixi canvas does not follow the text size of the browser.
- There is no mode with higher contrast.
- The texts are only in English.
