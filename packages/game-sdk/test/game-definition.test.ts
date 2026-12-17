import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  accept,
  createRandom,
  defineGame,
  noOptions,
  reject,
  z,
  type CommandContext,
  type GameDefinition,
  type GameResult,
  type NoOptions,
  type PlayerId,
  type SetupContext,
  type TransitionResult,
} from '../src/index.js';

const optionsSchema = z.object({ target: z.int().positive() });
type Options = z.infer<typeof optionsSchema>;

interface State {
  total: number;
  target: number;
  players: readonly PlayerId[];
  lastPlayer: PlayerId | null;
}
const commandSchema = z.object({ type: z.literal('ADD'), amount: z.int().positive() });
type Add = z.infer<typeof commandSchema>;
interface Added {
  type: 'ADDED';
  playerId: PlayerId;
  amount: number;
}
interface View {
  total: number;
  target: number;
}

/** Players add to a shared total, and whoever reaches the target wins. */
const parts = {
  id: 'reach-the-target',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema,
  commandSchema,
  setup: ({ players, options, random }: SetupContext<Options>): State => ({
    total: random.integer(0, 3),
    target: options.target,
    players,
    lastPlayer: null,
  }),
  getActivePlayers: ({ players }: State) => players,
  transition: (
    state: State,
    command: Add,
    { playerId }: CommandContext,
  ): TransitionResult<State, Added> => {
    if (state.total + command.amount > state.target) {
      return reject('TOO_MUCH', 'The total is too high.');
    }
    return accept({ ...state, total: state.total + command.amount, lastPlayer: playerId }, [
      { type: 'ADDED', playerId, amount: command.amount },
    ]);
  },
  getPlayerView: ({ total, target }: State): View => ({ total, target }),
  getPlayerEvent: (event: Added): Added => event,
  getGameResult: ({ total, target, lastPlayer }: State): GameResult | null =>
    total === target && lastPlayer !== null ? { winners: [lastPlayer] } : null,
};

type TypesOf<Game> =
  Game extends GameDefinition<infer S, infer C, infer E, infer V, infer O, infer P>
    ? [S, C, E, V, O, P]
    : never;

const random = createRandom('test');

describe('defineGame', () => {
  const game = defineGame({
    ...parts,
    getAvailableActions: (view): Add[] =>
      view.total < view.target ? [{ type: 'ADD', amount: view.target - view.total }] : [],
  });

  it('runs a complete match through the contract', () => {
    const options = game.optionsSchema.parse({ target: 5 });
    const start = game.setup({ players: ['ana', 'boris'], options, random });
    expect(game.getGameResult(start)).toBeNull();

    const rejected = game.transition(
      start,
      { type: 'ADD', amount: 6 },
      { playerId: 'ana', random },
    );
    expect(rejected).toMatchObject({ ok: false, error: { code: 'TOO_MUCH' } });

    const [action] = game.getAvailableActions?.(game.getPlayerView(start, 'ana'), 'ana') ?? [];
    if (!action) throw new Error('Expected an available action');
    const accepted = game.transition(start, action, { playerId: 'ana', random });
    if (!accepted.ok) throw new Error('Expected the command to be accepted');
    expect(accepted.events).toEqual([{ type: 'ADDED', playerId: 'ana', amount: action.amount }]);
    expect(game.getGameResult(accepted.state)).toEqual({ winners: ['ana'] });
  });

  it('infers every type', () => {
    expectTypeOf<TypesOf<typeof game>>().toEqualTypeOf<[State, Add, Added, View, Options, Added]>();
  });

  it('gives a game without options an empty options type', () => {
    expect(noOptions.safeParse({}).success).toBe(true);
    expect(noOptions.safeParse({ target: 1 }).success).toBe(false);
    const withoutOptions = defineGame({
      ...parts,
      optionsSchema: noOptions,
      setup: (): State => ({ total: 0, target: 3, players: [], lastPlayer: null }),
    });
    expect(withoutOptions.optionsSchema).toBe(noOptions);
    expectTypeOf<TypesOf<typeof withoutOptions>>().toEqualTypeOf<
      [State, Add, Added, View, NoOptions, Added]
    >();
  });

  it('rejects incorrect definitions at compile time', () => {
    // @ts-expect-error getGameResult is missing
    defineGame({ ...parts, getGameResult: undefined });
    // @ts-expect-error the result must list the winners
    defineGame({ ...parts, getGameResult: () => ({ winner: 'ana' }) });
    // @ts-expect-error the options do not match what setup expects
    defineGame({ ...parts, optionsSchema: z.object({ target: z.string() }) });
    defineGame({
      ...parts,
      // @ts-expect-error the view has no such property
      getAvailableActions: ({ secret }: { secret: number }): Add[] => [
        { type: 'ADD', amount: secret },
      ],
    });
    // @ts-expect-error a transition must return a result
    defineGame({ ...parts, transition: (state: State) => state });
  });

  it.each([
    { id: 'Tic Tac Toe' },
    { id: '' },
    { version: 0 },
    { version: 1.5 },
    { players: { min: 0, max: 2 } },
    { players: { min: 3, max: 2 } },
    { players: { min: 2, max: Infinity } },
  ])('rejects the metadata %j', (metadata) => {
    expect(() => defineGame({ ...parts, ...metadata })).toThrow(
      expect.objectContaining({ code: 'INVALID_GAME_DEFINITION' }),
    );
  });
});
