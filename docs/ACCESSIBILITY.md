# Accessibility

A canvas is one picture for the browser. A screen reader finds nothing in it, and the keyboard cannot
reach anything in it. This document describes what the platform does about that, and what it does not
do yet.

## The approach

The renderer puts invisible elements of the page above the canvas, one for each node with a meaning.
They follow the places of the nodes, also when the camera moves.

| Node                                        | Element                               |
| ------------------------------------------- | ------------------------------------- |
| Has an `interaction`                        | Button, with its `label` or its text  |
| Can be selected                             | Button that is pressed or not pressed |
| Has `interaction.disabled`                  | Disabled button without the focus     |
| Group or container with a `label`           | Group, when it contains a button      |
| Has a `label`, but nothing to use inside it | Image with this name                  |
| Text                                        | Text that is read again when changed  |
| Anything else                               | Nothing                               |

The elements cause the same intents as the pointer, so a game adapter needs no extra code. It only
needs good labels.

## The keys

| Key           | Action                                                                |
| ------------- | --------------------------------------------------------------------- |
| Tab           | The next thing to use: first hands and controls, and then the board   |
| Arrow keys    | The closest thing to use in this direction                            |
| Enter         | Use it, or put down what is carried                                   |
| Space         | Carry a piece that can be dragged. For everything else, same as Enter |
| Escape        | Stop carrying                                                         |
| `+`, `-`, `0` | Zoom in, zoom out, show the whole board                               |

Carrying replaces dragging. The places where the piece can go are marked, and the arrow keys move
only between them. When a node with the focus disappears, the focus goes to the closest other one.
The camera follows the focus.

## What a game must do

- Give a `label` to every node with an `interaction`, unless it has a text. A label says what the node
  is and what is on it, such as "Row 1, column 2, empty".
- Give a `label` to everything that a player must know, such as the number of seeds in a house.
- Never show something only with a color.
- Never put secret information into a label. A hidden card is "Hidden card".

## Motion

The renderer respects the reduced-motion setting of the device. Pieces are then in their new place at
once.

## Limits

- It was tested with automated tests of names, roles, focus, and keys. It was not tested with a real
  screen reader yet.
- Nothing announces the moves of other players. Only changed texts are read again, such as whose turn
  it is.
- Text on the canvas does not follow the text size of the browser. The player can zoom the board, but
  not panels on the screen.
- There is no mode with higher contrast.
- The hints for keys are only in English.
