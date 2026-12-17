import type { SetupContext, TransitionResult } from '@boardgame-studio/game-sdk';
import {
  accept,
  createRandom,
  defineGame,
  noOptions,
  z,
  type NoOptions,
} from '@boardgame-studio/game-sdk';
import { findNode, getScreenSize, isIntentOffered } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { buildModel, type GamePresentationAdapter, type PresentationInput } from '../src/index.js';

interface State {
  readonly numbers: readonly number[];
  readonly secret: number;
}
interface View {
  readonly numbers: readonly number[];
}
interface Command {
  readonly type: 'DISCARD';
  readonly indexes: number[];
}
interface Discarded {
  readonly type: 'DISCARDED';
}
/** The numbers that the player has marked. */
type Marks = readonly number[];

/** A game in which a player marks two numbers and discards them. */
const game = defineGame({
  id: 'discard',
  version: 1,
  players: { min: 1, max: 1 },
  optionsSchema: noOptions,
  commandSchema: z.object({ type: z.literal('DISCARD'), indexes: z.array(z.int()) }),
  setup: ({ random }: SetupContext<NoOptions>): State => ({
    numbers: [1, 2, 3, 4],
    secret: random.integer(1, 9),
  }),
  getActivePlayers: () => ['ana'],
  transition: (state: State, { indexes }: Command): TransitionResult<State, Discarded> =>
    accept({ ...state, numbers: state.numbers.filter((_item, at) => !indexes.includes(at)) }),
  getPlayerView: ({ numbers }: State): View => ({ numbers }),
  getPlayerEvent: (event: Discarded): Discarded => event,
  getGameResult: () => null,
});

const adapter: GamePresentationAdapter<View, Command, Discarded, Marks> = {
  initialInteraction: [],
  updateInteraction: ({ view, interaction }) =>
    interaction.filter((index) => index < view.numbers.length),
  buildScene: ({ view, interaction, pendingCommand, names, playerId, screen }) => ({
    world: {
      children: view.numbers.map((number, index) => ({
        kind: 'card',
        id: `number-${index}`,
        label: `Number ${number}`,
        x: index * 50,
        width: 40,
        height: 60,
        opacity: pendingCommand?.indexes.includes(index) ? 0.5 : 1,
        face: { text: `${number}` },
        interaction: { select: { selected: interaction.includes(index) } },
      })),
    },
    screen: {
      panels: [
        {
          kind: 'container',
          id: 'controls',
          layout: getScreenSize(screen) === 'compact' ? 'column' : 'row',
          children: [
            { kind: 'text', id: 'name', text: names[playerId] ?? '', size: 12, color: '#000000' },
            {
              kind: 'button',
              id: 'discard',
              text: 'Discard',
              interaction: { activate: true, disabled: interaction.length !== 2 },
            },
          ],
        },
      ],
    },
  }),
  mapIntent: ({ type, nodeId }, { interaction }) => {
    if (type === 'activate') return { command: { type: 'DISCARD', indexes: [...interaction] } };
    const index = Number(nodeId.replace('number-', ''));
    if (interaction.includes(index)) {
      return { interaction: interaction.filter((marked) => marked !== index) };
    }
    return interaction.length < 2 ? { interaction: [...interaction, index] } : null;
  },
};

const input: PresentationInput<View, Command, Marks> = {
  playerId: 'ana',
  view: { numbers: [1, 2, 3, 4] },
  actions: [],
  interaction: adapter.initialInteraction,
  pendingCommand: null,
  activePlayers: ['ana'],
  result: null,
  names: { ana: 'Ana' },
  screen: { width: 1280, height: 720 },
};

describe('an adapter', () => {
  it('turns several intents into one command', () => {
    let interaction = input.interaction;
    const select = (index: number) =>
      adapter.mapIntent({ type: 'select', nodeId: `number-${index}` }, { ...input, interaction });
    const apply = (index: number) => {
      const outcome = select(index);
      if (outcome && 'interaction' in outcome) interaction = outcome.interaction;
      return outcome;
    };
    const discard = { type: 'activate', nodeId: 'discard' } as const;

    apply(0);
    expect(isIntentOffered(buildModel(adapter, { ...input, interaction }, 1), discard)).toBe(false);
    apply(1);
    apply(1);
    apply(3);
    expect(apply(2)).toBeNull();
    expect(isIntentOffered(buildModel(adapter, { ...input, interaction }, 1), discard)).toBe(true);
    expect(adapter.mapIntent(discard, { ...input, interaction })).toEqual({
      command: { type: 'DISCARD', indexes: [0, 3] },
    });
  });

  it('can show a command that waits for its answer', () => {
    const pendingCommand: Command = { type: 'DISCARD', indexes: [1] };
    const model = buildModel(adapter, { ...input, pendingCommand }, 7);
    expect(model).toMatchObject({ version: 1, revision: 7 });
    expect(findNode(model, 'number-0')).toMatchObject({ opacity: 1 });
    expect(findNode(model, 'number-1')).toMatchObject({ opacity: 0.5 });
  });

  it('can arrange a small screen in another way', () => {
    const layoutFor = (width: number) =>
      buildModel(adapter, { ...input, screen: { width, height: 800 } }, 0).screen.panels[0]?.layout;
    expect([layoutFor(390), layoutFor(1280)]).toEqual(['column', 'row']);
  });

  it('cannot receive the state of the game', () => {
    const state = game.setup({ players: ['ana'], options: {}, random: createRandom('x') });
    const view = game.getPlayerView(state, 'ana');
    expect(buildModel(adapter, { ...input, view }, 0).world.children).toHaveLength(4);

    // The compiler refuses both, and there is nothing to find at run time either.
    const found: unknown[] = [
      // @ts-expect-error -- the view has no secret
      { ...input, view }.view.secret,
      // @ts-expect-error -- there is no state
      input.state,
    ];
    expect(found).toEqual([undefined, undefined]);
  });
});

describe('buildModel', () => {
  it('reports mistakes of the adapter', () => {
    const broken = {
      ...adapter,
      buildScene: () => ({ world: { children: [] }, screen: { panels: [{} as never] } }),
    };
    expect(() => buildModel(broken, input, 0)).toThrow(
      expect.objectContaining({
        code: 'INVALID_PRESENTATION',
        message: expect.stringContaining('screen.panels.0.') as string,
      }),
    );
  });
});
