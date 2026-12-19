# 10. Renderers are written by hand, and share code only through libraries

- Status: Accepted
- Date: 2026-12-19
- Changes: [ADR 8](0008-renderer-owns-experience.md), [ADR 9](0009-repository-layout.md)

## Context

[ADR 8](0008-renderer-owns-experience.md) made the renderer the owner of the player's experience. It kept the presentation adapter, the scene contract and the Pixi scene renderer as an optional toolkit, so that the seven games could move to the new boundary without a change.

The toolkit is a layer between the core and the picture. An adapter reads the view of the core and describes a scene, and the toolkit draws that scene. This layer has a cost, and it gives little back:

- It has the limits that ADR 8 names. The adapter, not the renderer, decides the layout, the input and the small screen.
- It is large: about 5,000 lines in `packages/scene/*`, 4,100 lines of adapters in the games, a `/scene` level in two plugins, and its own rules in the boundaries, the testkits, the playground and the docs.
- Each game already gets a DOM renderer and a Pixi renderer written by hand. With those, an adapter is a third picture of the same game, and it must change with every rule that changes what a player sees.
- A new kind of renderer, such as a terminal, cannot use it.

The renderers of several games will still repeat code: loading images, starting Pixi, dragging a thing to a place, drawing a playing card. That code should be written once. But it must not grow into a new scene under another name.

## Decision

### The scene toolkit goes away

The presentation adapters, `packages/scene/*` (`scene-contract`, `scene-sdk`, `scene-pixi`, `scene-renderer`), and the `/scene` level of the plugins are removed.

The order keeps every game playable:

1. Each example game gets a DOM renderer written by hand, which becomes its first renderer.
2. The useful parts of `scene-pixi` move into the Pixi kit, `renderer-kit-pixi`: starting Pixi in an element, the size of the screen and pixel density, assets by ID, a camera, pointer input, the hidden list for screen readers and the keyboard, and tweens that end in a promise.
3. The toolkit and the adapters are removed.

A game without a renderer still shows the list of its commands in the Studio.

### Shared code lives in libraries

Code that the renderers of several games repeat moves out of the games:

| What the code is about                                                           | Where it goes                                    |
| -------------------------------------------------------------------------------- | ------------------------------------------------ |
| Nothing about a mechanic: images, panels, drag and drop, tweens, a camera, focus | A kit: `renderer-kit-dom` or `renderer-kit-pixi` |
| A mechanic of a plugin: how playing cards or a board of spaces look and move     | A level of that plugin: `/dom` or `/pixi`        |
| One game only, but several renderers of it                                       | `renderers/shared` in the game                   |
| One renderer only                                                                | That renderer                                    |

Code moves when two places already repeat it. Nobody writes a helper for a need that may come.

### A kit is a library, not a layer

A kit or a plugin level holds helpers that a renderer calls when it wants them, such as "draw this card", "load this image", "let the player drag this to one of these places" or "wait until this tween ends". In particular:

- It has no description of the game between the core and the renderer: no scene, no nodes, no view model and no intents. The renderer reads the view of the core and the commands, and turns them into a picture itself.
- It never owns the loop, the layout or the input of the renderer.
- A renderer can use one helper and skip the rest, or use none.

If a kit starts to need a model of the game in order to work, the helper belongs in the game.

## Consequences

- Every renderer is code that its developer can read from the top, with no hidden layer that decides for it.
- The platform is smaller: one boundary (the protocol of ADR 8), two kits, and plugin levels for the mechanics that need them.
- A new game needs a renderer written by hand, even a small one. The template (`bgs create`) writes a small DOM renderer with `renderer-kit-dom`, so the first picture is still minutes away.
- Until the removal, the platform carries both the toolkit and the new renderers.
- The scene's keyboard control and screen reader support stay in the kits, and each renderer decides how to use them.
- `PLUGIN_LEVELS` becomes `core`, `dom` and `pixi`, and more levels come with new technologies.

## Alternatives considered

- **Keep the toolkit as an option.** It would save the work of the DOM renderers. But every renderer and plugin would keep two ways to draw, and the toolkit would stay the easy path that ADR 8 wanted to leave.
- **Replace the scene with a smaller shared model**, such as "zones with cards". It would be a scene again, with the same limits, only smaller at the start.
- **No shared code at all.** Each renderer would load images, start Pixi and draw cards on its own. That is a lot of copied code, and a fix in one copy would not reach the others.
