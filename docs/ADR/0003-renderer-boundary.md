# 3. The renderer knows only the Presentation Contract

- Status: Replaced by [ADR 8](0008-renderer-owns-experience.md)
- Date: 2026-12-17

## Context

We want to replace the renderer without touching a game, and to test a game's presentation without a browser. We also need a clear rule for which parts of the interface belong to React.

The plan's adapter builds a model from the player view alone. That leaves no place for a choice in progress. In Hearts, a player marks three cards before passing them. The marks are visible, but they are not a move yet.

## Decision

### The renderer receives a model and returns intents

The renderer depends only on `presentation-contract`. It never sees game state, player views, game commands, or game types.

Example: a player clicks a card. The renderer reports "node `card-7` was activated". It does not know that this is a card, or that clicking it plays it.

### React owns the application, and the renderer owns the game

The question is whether something belongs to the life of the application or to the active game. What it looks like does not matter.

- A "Leave match" button belongs to React.
- A "Pass cards" button belongs to the renderer, even though both are buttons.

React never creates or interprets a game command.

### The runtime stores interaction state, and the adapter changes it

Interaction state is a choice in progress that is not yet a command. The adapter defines its shape and decides how it changes. The runtime stores the current value.

```ts
interface GamePresentationAdapter<View, Event, Command, Interaction> {
  initialInteraction(view: View): Interaction;

  buildModel(input: { view: View; interaction: Interaction }): GamePresentationModel;

  mapIntent(
    intent: InteractionIntent,
    input: { view: View; interaction: Interaction },
  ): { command: Command } | { interaction: Interaction } | null;
}
```

This sketch shows the principle. The final interface is defined in Phase 4.

Example: in Hearts, a click on a card returns a new interaction state with that card marked. A click on "Pass cards" with three marked cards returns a command.

- The adapter's functions are pure.
- Interaction state is local to one player's device. It is never sent to the server or saved in the history.
- When a new view arrives, the adapter can drop choices that are no longer valid.

### Some state stays inside the renderer

Hover, camera position, drag position, and animation progress belong to the renderer. The adapter does not need them to decide what a move means.

## Consequences

- Every renderer gets multi-step choices without knowing any rules.
- Tests can send intents to an adapter and check the result without a browser.
- The adapter interface has one more type than in the plan.
- Other players cannot see a choice in progress. A game that needs this must use a command.

## Alternatives considered

- **Interaction state in the renderer.** Each renderer would need rules such as "at most three cards".
- **Interaction state in the game state.** Every click would become a command, fill the history, and travel to the server.
