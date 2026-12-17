import type { GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';
import { describe, expect, it } from 'vitest';
import { checkPresentation } from '../src/index.js';
import { privacy, secretGame, type Command, type Event, type View } from './secret-game.js';

type Adapter = GamePresentationAdapter<View, Command, Event, null>;

const adapter: Adapter = {
  initialInteraction: null,
  buildScene: ({ view, playerId, actions }) => ({
    world: {
      children: (view.hands[playerId]?.cards ?? []).map((card, index) => ({
        kind: 'card',
        id: `own-${index}`,
        label: card,
        width: 1,
        height: 1,
        face: { text: card },
        ...(actions.length > 0 ? { interaction: { activate: true } } : {}),
      })),
    },
    screen: { panels: [] },
  }),
  mapIntent: ({ nodeId }, { actions }) => {
    const command = actions[Number(nodeId.replace('own-', ''))];
    return command ? { command } : null;
  },
};
const check = (change: Partial<Adapter>) => () => {
  checkPresentation(secretGame, { ...adapter, ...change }, { secrets: privacy.secrets });
};

describe('checkPresentation', () => {
  it('accepts an adapter that can play the game', () => {
    expect(check({})).not.toThrow();
  });

  it('finds an illegal command', () => {
    const mapIntent = () => ({ command: { type: 'PLAY', card: 'pink' } as const });
    expect(check({ mapIntent })).toThrow(/leads to \{"type":"PLAY","card":"pink"\}, which is not/);
  });

  it('finds a picture that does not let the player act', () => {
    expect(check({ mapIntent: () => null })).toThrow(/offers no way to choose a command/);
    const buildScene = () => ({ world: { children: [] }, screen: { panels: [] } });
    expect(check({ buildScene })).toThrow(/offers no way to choose a command/);
  });

  it('finds an animation that does not fit', () => {
    const mapEvents = () => ({ kind: 'highlight', nodeId: 'moon' }) as const;
    expect(check({ mapEvents })).toThrow(/"moon" needs a node[^]*Player: ana\nRevision: 1/);
  });

  it('finds a secret in an ID', () => {
    const leaky = { ...secretGame, getPlayerView: (state: object) => state as View };
    const buildScene: Adapter['buildScene'] = ({ view }) => ({
      world: {
        children: Object.values(view.hands as unknown as Record<string, string[]>)
          .flat()
          .map((card) => ({ kind: 'card', id: `card-${card}`, width: 1, height: 1, face: null })),
      },
      screen: { panels: [] },
    });
    expect(() => {
      checkPresentation(leaky, { ...adapter, buildScene }, { secrets: privacy.secrets });
    }).toThrow(/shows the secret "\w+" in "world\.children\[\d\]\.id"/);
  });
});
