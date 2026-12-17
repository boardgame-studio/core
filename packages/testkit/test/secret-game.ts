import {
  accept,
  createTurnOrder,
  dealCards,
  defineGame,
  nextTurn,
  noOptions,
  reject,
  removeCards,
  viewHands,
  z,
  type CommandContext,
  type GameResult,
  type Hands,
  type HandView,
  type NoOptions,
  type PlayerId,
  type Random,
  type SetupContext,
  type TransitionResult,
  type TurnOrder,
} from '@boardgame-studio/game-sdk';

const CARDS = ['red', 'green', 'blue', 'white', 'black', 'gold'];

export interface State {
  readonly turns: TurnOrder;
  readonly hands: Hands<string>;
  readonly table: readonly string[];
  /** Secret until the end. */
  readonly bonus: number;
}
export interface View {
  readonly turns: TurnOrder;
  readonly hands: Readonly<Record<PlayerId, HandView<string>>>;
  readonly table: readonly string[];
}
export interface Command {
  readonly type: 'PLAY';
  readonly card: string;
}
export interface Event {
  readonly type: 'PLAYED';
  readonly card: string;
  /** For the player who played. */
  readonly nextCard?: string;
}

/** A tiny game with hidden cards and a hidden number. Players put one card after another on the table. */
export const secretGame = defineGame({
  id: 'secret-game',
  version: 1,
  players: { min: 2, max: 3 },
  optionsSchema: noOptions,
  commandSchema: z.object({ type: z.literal('PLAY'), card: z.string() }),
  setup: ({ players, random }: SetupContext<NoOptions>): State => ({
    turns: createTurnOrder(players),
    hands: dealCards(random.shuffle(CARDS), players, 2).hands,
    table: [],
    bonus: random.integer(1, 1000),
  }),
  getActivePlayers: ({ turns }) => [turns.current],
  transition: (
    state: State,
    { card }: Command,
    { playerId }: CommandContext,
  ): TransitionResult<State, Event> => {
    const hand = removeCards(state.hands[playerId] ?? [], [card]);
    if (!hand) return reject('NOT_IN_HAND', 'You do not have this card.');
    const [nextCard] = hand;
    return accept(
      {
        ...state,
        turns: nextTurn(state.turns),
        hands: { ...state.hands, [playerId]: hand },
        table: [...state.table, card],
      },
      [{ type: 'PLAYED', card, ...(nextCard === undefined ? {} : { nextCard }) }],
    );
  },
  getPlayerView: ({ turns, hands, table }: State, playerId): View => ({
    turns,
    hands: viewHands(hands, playerId),
    table,
  }),
  getPlayerEvent: ({ type, card }: Event): Event => ({ type, card }),
  getAvailableActions: ({ hands }, playerId): readonly Command[] =>
    (hands[playerId]?.cards ?? []).map((card) => ({ type: 'PLAY', card })),
  getGameResult: ({ hands }): GameResult | null =>
    Object.values(hands).every((hand) => hand.length === 0) ? { winners: [] } : null,
});

export const privacy = {
  secrets: ({ hands }: State, playerId: PlayerId) =>
    Object.keys(hands).flatMap((owner) => (owner === playerId ? [] : (hands[owner] ?? []))),
  changeSecrets: (state: State, _playerId: PlayerId, random: Random): State => ({
    ...state,
    bonus: state.bonus + random.integer(1, 5),
  }),
};
