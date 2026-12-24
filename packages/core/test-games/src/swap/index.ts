import {
  accept,
  defineGame,
  noOptions,
  reject,
  SPECTATOR_ID,
  z,
  type CommandContext,
  type GameResult,
  type NoOptions,
  type PlayerId,
  type SetupContext,
  type TransitionResult,
} from '@boardgame-studio/sdk';

/**
 * A tiny card game for the tests of the platform. Each player gets three secret cards at random.
 * First all players choose a card at the same time, and each passes it to the next player. Then
 * they play one card each in turn until the hands are empty. A card scores its number, and the
 * highest score wins.
 */

export const HAND_SIZE = 3;

export type Phase = 'PASS' | 'PLAY';

export interface State {
  readonly players: readonly PlayerId[];
  readonly phase: Phase;
  readonly hands: Readonly<Record<PlayerId, readonly number[]>>;
  /** The card that each player chose to pass, until all have chosen. */
  readonly chosen: Readonly<Record<PlayerId, number | null>>;
  readonly scores: Readonly<Record<PlayerId, number>>;
  /** The number of cards played. */
  readonly turn: number;
}

const card = z.int().min(1);
const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PASS_CARD'), card }),
  z.object({ type: z.literal('PLAY_CARD'), card }),
]);
export type Command = z.infer<typeof commandSchema>;

export type Event =
  | { readonly type: 'CARD_CHOSEN'; readonly playerId: PlayerId }
  /** Only the two players see the card. */
  | {
      readonly type: 'CARD_PASSED';
      readonly from: PlayerId;
      readonly to: PlayerId;
      readonly card: number | null;
    }
  | { readonly type: 'CARD_PLAYED'; readonly playerId: PlayerId; readonly card: number };

export interface View {
  readonly players: readonly PlayerId[];
  readonly phase: Phase;
  readonly hand: readonly number[];
  readonly handSizes: Readonly<Record<PlayerId, number>>;
  /** The players who have chosen a card to pass. */
  readonly chosen: readonly PlayerId[];
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly activePlayers: readonly PlayerId[];
}

function setup({ players, random }: SetupContext<NoOptions>): State {
  const deck = random.shuffle(
    Array.from({ length: players.length * HAND_SIZE }, (_, index) => index + 1),
  );
  const hands = Object.fromEntries(
    players.map((playerId, seat) => [
      playerId,
      deck.slice(seat * HAND_SIZE, (seat + 1) * HAND_SIZE).sort((a, b) => a - b),
    ]),
  );
  return {
    players,
    phase: 'PASS',
    hands,
    chosen: Object.fromEntries(players.map((playerId) => [playerId, null])),
    scores: Object.fromEntries(players.map((playerId) => [playerId, 0])),
    turn: 0,
  };
}

function getActivePlayers(state: State): readonly PlayerId[] {
  if (state.phase === 'PASS') return state.players.filter((id) => state.chosen[id] === null);
  if (getGameResult(state) !== null) return [];
  return [state.players[state.turn % state.players.length] ?? ''];
}

function transition(
  state: State,
  command: Command,
  { playerId }: CommandContext,
): TransitionResult<State, Event> {
  const hand = state.hands[playerId] ?? [];
  if (!hand.includes(command.card)) return reject('NOT_IN_HAND', 'You do not have this card.');
  const rest = hand.filter((held) => held !== command.card);
  if (command.type === 'PASS_CARD') {
    if (state.phase !== 'PASS') return reject('WRONG_PHASE', 'You cannot pass a card now.');
    const chosen = { ...state.chosen, [playerId]: command.card };
    const hands = { ...state.hands, [playerId]: rest };
    return passWhenAllChose({ ...state, chosen, hands }, playerId);
  }
  if (state.phase !== 'PLAY') return reject('WRONG_PHASE', 'You cannot play a card now.');
  return accept(
    {
      ...state,
      hands: { ...state.hands, [playerId]: rest },
      scores: { ...state.scores, [playerId]: (state.scores[playerId] ?? 0) + command.card },
      turn: state.turn + 1,
    },
    [{ type: 'CARD_PLAYED', playerId, card: command.card }],
  );
}

function passWhenAllChose(state: State, playerId: PlayerId): TransitionResult<State, Event> {
  const events: Event[] = [{ type: 'CARD_CHOSEN', playerId }];
  if (state.players.some((id) => state.chosen[id] === null)) return accept(state, events);
  const hands = { ...state.hands };
  state.players.forEach((from, seat) => {
    const to = state.players[(seat + 1) % state.players.length] ?? from;
    const passed = state.chosen[from] ?? 0;
    hands[to] = [...(hands[to] ?? []), passed].sort((a, b) => a - b);
    events.push({ type: 'CARD_PASSED', from, to, card: passed });
  });
  return accept({ ...state, phase: 'PLAY', hands }, events);
}

function getPlayerView(state: State, playerId: PlayerId): View {
  return {
    players: state.players,
    phase: state.phase,
    hand: state.hands[playerId] ?? [],
    handSizes: Object.fromEntries(state.players.map((id) => [id, state.hands[id]?.length ?? 0])),
    chosen: state.players.filter((id) => state.chosen[id] !== null),
    scores: state.scores,
    activePlayers: getActivePlayers(state),
  };
}

function getPlayerEvent(event: Event, playerId: PlayerId): Event {
  if (event.type !== 'CARD_PASSED' || event.from === playerId || event.to === playerId) {
    return event;
  }
  return { ...event, card: null };
}

function getAvailableActions(view: View, playerId: PlayerId): readonly Command[] {
  if (!view.activePlayers.includes(playerId)) return [];
  const type = view.phase === 'PASS' ? 'PASS_CARD' : 'PLAY_CARD';
  return view.hand.map((held) => ({ type, card: held }));
}

function getGameResult(state: State): GameResult | null {
  if (state.phase !== 'PLAY' || state.players.some((id) => (state.hands[id]?.length ?? 0) > 0)) {
    return null;
  }
  const best = Math.max(...state.players.map((id) => state.scores[id] ?? 0));
  return { winners: state.players.filter((id) => state.scores[id] === best) };
}

export default defineGame({
  id: 'swap',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: noOptions,
  commandSchema,
  setup,
  getActivePlayers,
  transition,
  getPlayerView,
  getPlayerEvent,
  spectators: {
    getView: (state) => getPlayerView(state, SPECTATOR_ID),
    getEvent: (event) => getPlayerEvent(event, SPECTATOR_ID),
  },
  getAvailableActions,
  getGameResult,
});
