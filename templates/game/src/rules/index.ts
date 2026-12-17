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

const optionsSchema = z.object({
  /** The first player with this many points wins. */
  target: z.int().min(10).max(1000).default(100),
});
export type Options = z.infer<typeof optionsSchema>;

const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ROLL') }),
  z.object({ type: z.literal('HOLD') }),
]);
export type Command = z.infer<typeof commandSchema>;

export interface State {
  readonly target: number;
  readonly turns: TurnOrder;
  readonly scores: Scores;
  /** Points that the current player loses with a 1, and keeps with HOLD. */
  readonly atRisk: number;
  /** What the die shows, or `null` before the first roll. */
  readonly lastRoll: number | null;
}

export type Event =
  | { readonly type: 'DIE_ROLLED'; readonly playerId: PlayerId; readonly value: number }
  | { readonly type: 'POINTS_KEPT'; readonly playerId: PlayerId; readonly points: number };

function setup({ players, options }: SetupContext<Options>): State {
  return {
    target: options.target,
    turns: createTurnOrder(players),
    scores: createScores(players),
    atRisk: 0,
    lastRoll: null,
  };
}

function getActivePlayers(state: State): readonly PlayerId[] {
  return getGameResult(state) === null ? [state.turns.current] : [];
}

function transition(
  state: State,
  command: Command,
  { playerId, random }: CommandContext,
): TransitionResult<State, Event> {
  switch (command.type) {
    case 'ROLL': {
      const value = random.integer(1, 6);
      const next =
        value === 1
          ? { ...state, lastRoll: value, atRisk: 0, turns: nextTurn(state.turns) }
          : { ...state, lastRoll: value, atRisk: state.atRisk + value };
      return accept(next, [{ type: 'DIE_ROLLED', playerId, value }]);
    }
    case 'HOLD': {
      if (state.atRisk === 0) return reject('NOTHING_TO_KEEP', 'Roll the die first.');
      const next = {
        ...state,
        atRisk: 0,
        scores: addScore(state.scores, playerId, state.atRisk),
        turns: nextTurn(state.turns),
      };
      return accept(next, [{ type: 'POINTS_KEPT', playerId, points: state.atRisk }]);
    }
  }
}

/** Pig has no secrets, so every player sees the complete state. */
function getPlayerView(state: State): State {
  return state;
}

function getPlayerEvent(event: Event): Event {
  return event;
}

function getAvailableActions(view: State, playerId: PlayerId): readonly Command[] {
  if (!getActivePlayers(view).includes(playerId)) return [];
  return view.atRisk === 0 ? [{ type: 'ROLL' }] : [{ type: 'ROLL' }, { type: 'HOLD' }];
}

function getGameResult({ scores, target }: State): GameResult | null {
  return Object.values(scores).some((score) => score >= target) ? resultFromScores(scores) : null;
}

export default defineGame({
  id: 'pig',
  version: 1,
  players: { min: 2, max: 6 },
  optionsSchema,
  commandSchema,
  setup,
  getActivePlayers,
  transition,
  getPlayerView,
  getPlayerEvent,
  getAvailableActions,
  getGameResult,
});
