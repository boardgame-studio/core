import {
  accept,
  addScore,
  createScores,
  createTurnOrder,
  defineGame,
  nextTurn,
  reject,
  resultFromScores,
  z,
  type CommandContext,
  type GameResult,
  type PlayerId,
  type Scores,
  type SetupContext,
  type TransitionResult,
  type TurnOrder,
} from '@boardgame-studio/game-sdk';

const optionsSchema = z.object({ target: z.int().min(1).max(1000).default(20) });
const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('DIG') }),
  z.object({ type: z.literal('GIVE'), to: z.string(), amount: z.int().positive() }),
]);

export type Command = z.infer<typeof commandSchema>;
export interface State {
  readonly target: number;
  readonly turns: TurnOrder;
  /** Secret: a player sees only their own score until the end. */
  readonly scores: Scores;
}
export type Event =
  | { readonly type: 'DUG'; readonly playerId: PlayerId; readonly found?: number }
  | { readonly type: 'SLEPT'; readonly playerId: PlayerId; readonly lost: number }
  | { readonly type: 'GIVEN'; readonly from: PlayerId; readonly to: PlayerId };
export interface View {
  readonly score: number;
  readonly current: PlayerId;
}

function getGameResult({ scores, target }: State): GameResult | null {
  return Object.values(scores).some((score) => score >= target) ? resultFromScores(scores) : null;
}

/** A small game for engine tests. It has randomness, secrets, options, and illegal moves. */
export const treasure = defineGame({
  id: 'treasure',
  version: 3,
  players: { min: 2, max: 4 },
  optionsSchema,
  commandSchema,
  setup: ({ players, options, random }: SetupContext<z.infer<typeof optionsSchema>>): State => ({
    target: options.target,
    turns: createTurnOrder(players, random.pick(players)),
    scores: createScores(players),
  }),
  getActivePlayers: ({ turns }) => [turns.current],
  transition: (
    state: State,
    command: Command,
    { playerId, random }: CommandContext,
  ): TransitionResult<State, Event> => {
    const turns = nextTurn(state.turns);
    if (command.type === 'DIG') {
      const found = random.integer(1, 6);
      return accept({ ...state, turns, scores: addScore(state.scores, playerId, found) }, [
        { type: 'DUG', playerId, found },
      ]);
    }
    const { to, amount } = command;
    // Use the generator before the refusal, to prove that the engine restores it.
    random.integer(1, 6);
    if (!Object.hasOwn(state.scores, to) || to === playerId) {
      return reject('INVALID_RECEIVER', 'Choose another player.');
    }
    if ((state.scores[playerId] ?? 0) < amount) {
      return reject('NOT_ENOUGH', 'You do not have that much treasure.', { amount });
    }
    const scores = addScore(addScore(state.scores, playerId, -amount), to, amount);
    return accept({ ...state, turns, scores }, [{ type: 'GIVEN', from: playerId, to }]);
  },
  getPlayerView: ({ scores, turns }: State, playerId): View => ({
    score: scores[playerId] ?? 0,
    current: turns.current,
  }),
  getPlayerEvent: (event: Event, playerId): Event | null => {
    if (event.type === 'DUG') {
      return event.playerId === playerId ? event : { type: 'DUG', playerId: event.playerId };
    }
    if (event.type === 'SLEPT') return event;
    return event.from === playerId || event.to === playerId ? event : null;
  },
  getAvailableActions: (): readonly Command[] => [{ type: 'DIG' }],
  timer: {
    getTimeLimit: ({ turns }) => ({ id: `round-${turns.round}-${turns.current}`, seconds: 30 }),
    onTimeout: ({ turns, scores, ...state }, { random }) => {
      const playerId = turns.current;
      const lost = Math.min(random.integer(0, 2), scores[playerId] ?? 0);
      return accept(
        { ...state, turns: nextTurn(turns), scores: addScore(scores, playerId, -lost) },
        [{ type: 'SLEPT', playerId, lost }],
      );
    },
  },
  getGameResult,
});
