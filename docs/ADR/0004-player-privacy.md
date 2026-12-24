# 4. Everything a player receives is filtered for that player

- Status: Accepted
- Date: 2026-12-17

## Context

A player can inspect everything that reaches their browser. Hiding a card in the renderer does not protect it.

The plan filters the state through `getPlayerView`. Other data can leak the same secrets. A transition returns one list of events, and an event such as "Ana drew the queen of spades" reveals the card even when the view hides it.

## Decision

**A player receives only data that the game has prepared for that player.** Full state and raw events never leave the authoritative runtime.

| Data              | How it is protected                                                      |
| ----------------- | ------------------------------------------------------------------------ |
| State             | `getPlayerView(state, playerId)` returns what the player may see         |
| Events            | `getPlayerEvent(event, playerId)` returns the player's version or `null` |
| Available actions | The game calculates them for one player, from what that player may know  |
| Rule errors       | Only the acting player receives them, and they contain no hidden facts   |
| Seed and RNG      | Never sent to a player during a match                                    |

### Each game filters its own events

`getPlayerEvent` can return the full event, a version with less detail, or nothing. It is a required part of the contract. A game without secrets returns the event unchanged, and that choice is then visible in its code.

Example from Hearts, where Ana passes three cards to Boris:

```ts
// The event inside the engine
{ type: 'CARDS_PASSED', from: 'ana', to: 'boris', cards: ['QS', 'AH', '2C'] }

// What Ana and Boris receive
{ type: 'CARDS_PASSED', from: 'ana', to: 'boris', cards: ['QS', 'AH', '2C'] }

// What everyone else receives
{ type: 'CARDS_PASSED', from: 'ana', to: 'boris', count: 3 }
```

When a card is played to a trick, every player receives the same full event.

### IDs must not reveal secrets

A hidden card must not have an ID that identifies it, or an ID that stays the same when the card moves between hidden places. The same rule applies to node IDs and asset IDs in the presentation model.

### The server is authoritative

- In a hosted match, only the server holds the full state and decides whether a move is legal.
- Player identity comes from the authenticated session. A player ID inside a command is never trusted.

### Local matches follow the same path

Adapters receive filtered views and events in local play too. Leaks then appear during development and not only after hosting. The Studio's State Inspector is the one exception, and it works only for local sessions.

## Consequences

- Every game must write one more function, even when it has no secrets.
- The test kit can look for leaks: change only the hidden state, and the player's data must stay the same.
- Views are calculated per player, so the cost grows with the number of players.
- Spectators see only what every player knows (2026-12-24). A host cannot calculate that from the views of the players, because each has its own shape, so the game writes it: `spectators.getView` and `spectators.getEvent`. The privacy check of the test kit counts the secrets of all players for a spectator. A game without `spectators` cannot be watched.

## Alternatives considered

- **Mark each event as public or private.** This is simpler, but a partly hidden event would need two separate events.
- **Send no events, only views.** Nothing could leak through events, but animations and the event timeline would have to guess what happened.
