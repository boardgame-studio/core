import type { SavedMatch } from '@boardgame-studio/state-engine';
import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { createTimeline } from '../src/panels/timeline.js';

const event = { type: 'DEALT', card: 'K' };
const history: SavedMatch['history'] = [
  {
    kind: 'command',
    revision: 1,
    playerId: 'a',
    command: { type: 'DEAL' },
    events: [event, event],
  },
  { kind: 'timeout', revision: 2, limitId: 'round', events: [event] },
  { kind: 'undo', revision: 3, to: 1 },
];
const match = {
  saved: { players: ['a', 'b'], history },
  sights: [
    [
      { all: ['a', 'b'], partly: [] },
      { all: ['a'], partly: ['b'] },
    ],
    [{ all: [], partly: [] }],
    [],
  ],
} as unknown as MatchReport;

describe('the timeline', () => {
  it('lists commands, timeouts, and undos from the newest', () => {
    expect(createTimeline(match)).toMatchObject([
      { revision: 3, player: null, title: 'Undo, back to revision 1', isUndone: false },
      { revision: 2, player: null, title: 'Time is over: round', isUndone: true },
      { revision: 1, player: 'a', title: '{"type":"DEAL"}', isUndone: false },
    ]);
  });

  it('says who can see an event', () => {
    const [, timeout, command] = createTimeline(match);
    expect(command?.events).toMatchObject([
      { all: null, partly: [] },
      { all: ['a'], partly: ['b'] },
    ]);
    expect(timeout?.events).toMatchObject([{ all: [], partly: [] }]);
  });
});
