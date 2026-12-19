import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import { describeStatus, type GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';

type AnyAdapter = GamePresentationAdapter<unknown, GameCommand, GameEvent, unknown>;

/** More buttons do not fit on a screen. */
const LIMIT = 12;

/**
 * Makes a game playable that has no picture yet. It shows the view of the player as text, and one
 * button for each command.
 */
export const listAdapter: AnyAdapter = {
  initialInteraction: null,

  buildScene(input) {
    const { actions, view, screen } = input;
    const shown = actions.slice(0, LIMIT);
    const rest = actions.length - shown.length;
    return {
      world: { background: '#1f2933', children: [] },
      screen: {
        panels: [
          {
            kind: 'container',
            id: 'list',
            layout: 'column',
            anchor: 'top',
            margin: 16,
            gap: 10,
            children: [
              {
                kind: 'text',
                id: 'status',
                text: describeStatus(input),
                size: 22,
                weight: 'bold',
                color: '#f5f7fa',
              },
              {
                kind: 'text',
                id: 'view',
                text: shorten(JSON.stringify(view, null, 1), 600),
                size: 12,
                color: '#cbd2d9',
                maxWidth: Math.max(screen.width - 48, 100),
              },
              ...shown.map(
                (command, index) =>
                  ({
                    kind: 'button',
                    id: `command-${index}`,
                    text: shorten(describe(command), 48),
                    interaction: { activate: true },
                  }) as const,
              ),
              ...(rest > 0
                ? [
                    {
                      kind: 'text',
                      id: 'rest',
                      text: `and ${rest} more`,
                      size: 14,
                      color: '#cbd2d9',
                    } as const,
                  ]
                : []),
            ],
          },
        ],
      },
    };
  },

  mapIntent({ nodeId }, { actions }) {
    const command = actions.find((_command, index) => nodeId === `command-${index}`);
    return command ? { command } : null;
  },
};

function describe({ type, ...details }: GameCommand): string {
  const text = Object.entries(details).map(([name, value]) => `${name} ${JSON.stringify(value)}`);
  return [type, ...text].join(' ');
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
