import type { ScreenNode } from '@boardgame-studio/presentation-contract';
import {
  describeStatus,
  markWinner,
  type GamePresentationAdapter,
  type PresentationInput,
} from '@boardgame-studio/presentation-sdk';
// The renderer needs only the types of the core.
import type { Command, Event, State } from 'my-game/rules';

const COLORS = { background: '#3b2f4a', text: '#f5f7fa', current: '#f7c948' } as const;

type Input = PresentationInput<State, Command, null>;

function buildScores({ view, names, activePlayers, result }: Input): ScreenNode[] {
  return Object.entries(view.scores).map(([id, score], seat) => ({
    kind: 'text',
    id: `score-${seat}`,
    text: `${markWinner(names[id] ?? id, id, result)}: ${score}`,
    size: 18,
    color: activePlayers.includes(id) ? COLORS.current : COLORS.text,
  }));
}

/** Shows a button that a player can use only when its command is possible now. */
function buildButton(
  { actions }: Input,
  { type, text, tone }: { type: Command['type']; text: string; tone: 'primary' | 'neutral' },
): ScreenNode {
  const isPossible = actions.some((action) => action.type === type);
  return {
    kind: 'button',
    id: type,
    text,
    tone,
    interaction: { activate: true, disabled: !isPossible },
  };
}

const adapter: GamePresentationAdapter<State, Command, Event, null> = {
  // Pig needs no steps before a command, such as a selected card.
  initialInteraction: null,

  buildScene(input) {
    const { view } = input;
    return {
      world: {
        background: COLORS.background,
        camera: {
          bounds: { x: -150, y: -110, width: 300, height: 250 },
          insets: { top: 130, right: 16, bottom: 90, left: 16 },
        },
        children: [
          {
            kind: 'sprite',
            id: 'die',
            asset: `die-${view.lastRoll ?? 6}`,
            width: 140,
            height: 140,
            label: view.lastRoll === null ? 'The die' : `The die shows ${view.lastRoll}`,
          },
          {
            kind: 'text',
            id: 'at-risk',
            y: 110,
            text: `${view.atRisk} points at risk`,
            size: 22,
            color: COLORS.text,
          },
        ],
      },
      screen: {
        panels: [
          {
            kind: 'container',
            id: 'header',
            layout: 'column',
            anchor: 'top',
            margin: 12,
            gap: 10,
            children: [
              {
                kind: 'text',
                id: 'status',
                text: describeStatus(input),
                size: 24,
                weight: 'bold',
                color: COLORS.text,
              },
              {
                kind: 'container',
                id: 'scores',
                layout: 'row',
                gap: 20,
                children: buildScores(input),
              },
            ],
          },
          {
            kind: 'container',
            id: 'controls',
            layout: 'row',
            anchor: 'bottom',
            margin: 20,
            gap: 12,
            children: [
              buildButton(input, { type: 'ROLL', text: 'Roll', tone: 'primary' }),
              buildButton(input, {
                type: 'HOLD',
                text: `Keep ${view.atRisk}`,
                tone: 'neutral',
              }),
            ],
          },
        ],
      },
    };
  },

  mapIntent({ nodeId }, { actions }) {
    const command = actions.find(({ type }) => type === nodeId);
    return command ? { command } : null;
  },

  mapEvents(events) {
    const hasRoll = events.some(({ type }) => type === 'DIE_ROLLED');
    return hasRoll ? { kind: 'highlight', nodeId: 'die', duration: 300 } : null;
  },
};

export default adapter;
