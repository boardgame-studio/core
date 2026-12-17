import {
  PRESENTATION_VERSION,
  type GamePresentationModel,
} from '@boardgame-studio/presentation-contract';

export const READY_BUTTON = 'hand-over-ready';

/** Covers the screen until the next player has the device. It shows nothing from the match. */
export function buildHandOver(name: string, revision: number): GamePresentationModel {
  return {
    version: PRESENTATION_VERSION,
    revision,
    world: { background: '#1f2933', children: [] },
    screen: {
      panels: [
        {
          kind: 'container',
          id: 'hand-over',
          layout: 'column',
          anchor: 'center',
          margin: 16,
          gap: 24,
          children: [
            {
              kind: 'text',
              id: 'hand-over-text',
              text: `Pass the device to ${name}`,
              size: 26,
              weight: 'bold',
              color: '#f5f7fa',
              maxWidth: 320,
            },
            {
              kind: 'button',
              id: READY_BUTTON,
              text: `I am ${name}`,
              tone: 'primary',
              interaction: { activate: true },
            },
          ],
        },
      ],
    },
  };
}
