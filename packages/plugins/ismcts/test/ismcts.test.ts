import {
  accept,
  createRandom,
  defineGame,
  noOptions,
  parsePluginManifest,
  randomAgent,
  reject,
  z,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type NoOptions,
  type PlayerAgent,
  type PlayerId,
  type Random,
} from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import manifest from '../plugin.json' with { type: 'json' };
import { createSearchAgent, searchCommand, type SearchModel } from '../src/agents/index.js';

/** Players take 1 to 3 sticks in turn. Whoever takes the last stick wins. */
interface NimState {
  readonly sticks: number;
  readonly players: readonly PlayerId[];
  readonly turn: number;
  readonly winner: PlayerId | null;
}
interface NimCommand {
  readonly type: 'TAKE';
  readonly count: number;
}

const nim = defineGame({
  id: 'nim',
  version: 1,
  players: { min: 2, max: 2 },
  optionsSchema: noOptions,
  commandSchema: z.object({ type: z.literal('TAKE'), count: z.int() }),
  setup: ({ players }): NimState => ({ sticks: 10, players, turn: 0, winner: null }),
  getActivePlayers: (state: NimState): readonly PlayerId[] =>
    state.winner === null ? [state.players[state.turn % 2] ?? ''] : [],
  transition(state: NimState, command: NimCommand, { playerId }) {
    if (command.count < 1 || command.count > Math.min(3, state.sticks)) {
      return reject('TOO_MANY', 'Take from 1 to 3 sticks.');
    }
    const sticks = state.sticks - command.count;
    return accept<NimState, { type: 'TAKEN' }>({
      ...state,
      sticks,
      turn: state.turn + 1,
      winner: sticks === 0 ? playerId : null,
    });
  },
  getPlayerView: (state: NimState): NimState => state,
  getPlayerEvent: (event: { type: 'TAKEN' }) => event,
  getAvailableActions: (view: NimState): readonly NimCommand[] =>
    [1, 2, 3].filter((count) => count <= view.sticks).map((count) => ({ type: 'TAKE', count })),
  getGameResult: (state: NimState): GameResult | null =>
    state.winner === null ? null : { winners: [state.winner] },
});

const nimModel: SearchModel<NimState, NimCommand, NimState> = {
  game: nim,
  determinize: (view) => view,
};

/**
 * Each player gets 3 of the cards 1 to 9, and 3 cards stay hidden. In each of 3 rounds, the leader
 * plays a card, then the other player. The higher card wins the round and leads the next one. Two
 * rounds win the match.
 */
interface DuelState {
  readonly players: readonly PlayerId[];
  readonly hands: Readonly<Record<PlayerId, readonly number[]>>;
  readonly hidden: readonly number[];
  readonly leader: PlayerId;
  readonly played: number | null;
  readonly wins: Readonly<Record<PlayerId, number>>;
  readonly seen: readonly number[];
}
interface DuelView {
  readonly hand: readonly number[];
  readonly players: readonly PlayerId[];
  readonly leader: PlayerId;
  readonly played: number | null;
  readonly wins: Readonly<Record<PlayerId, number>>;
  readonly seen: readonly number[];
}
interface DuelCommand {
  readonly type: 'PLAY';
  readonly card: number;
}

const other = (state: { readonly players: readonly PlayerId[] }, id: PlayerId) =>
  state.players.find((player) => player !== id) ?? '';

const duel = defineGame({
  id: 'duel',
  version: 1,
  players: { min: 2, max: 2 },
  optionsSchema: noOptions,
  commandSchema: z.object({ type: z.literal('PLAY'), card: z.int() }),
  setup({ players, random }): DuelState {
    const deck = random.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const [first = '', second = ''] = players;
    return {
      players,
      hands: { [first]: deck.slice(0, 3), [second]: deck.slice(3, 6) },
      hidden: deck.slice(6),
      leader: first,
      played: null,
      wins: { [first]: 0, [second]: 0 },
      seen: [],
    };
  },
  getActivePlayers(state: DuelState): readonly PlayerId[] {
    if (Object.values(state.wins).some((wins) => wins >= 2)) return [];
    return [state.played === null ? state.leader : other(state, state.leader)];
  },
  transition(state: DuelState, { card }: DuelCommand, { playerId }) {
    const hand = state.hands[playerId] ?? [];
    if (!hand.includes(card)) return reject('NOT_IN_HAND', 'Play a card from your hand.');
    const hands = { ...state.hands, [playerId]: hand.filter((item) => item !== card) };
    if (state.played === null) {
      return accept<DuelState, { type: 'PLAYED' }>({ ...state, hands, played: card });
    }
    const winner = card > state.played ? playerId : state.leader;
    return accept<DuelState, { type: 'PLAYED' }>({
      ...state,
      hands,
      played: null,
      leader: winner,
      wins: { ...state.wins, [winner]: (state.wins[winner] ?? 0) + 1 },
      seen: [...state.seen, state.played, card],
    });
  },
  getPlayerView: (state: DuelState, playerId: PlayerId): DuelView => ({
    hand: state.hands[playerId] ?? [],
    players: state.players,
    leader: state.leader,
    played: state.played,
    wins: state.wins,
    seen: state.seen,
  }),
  getPlayerEvent: (event: { type: 'PLAYED' }) => event,
  getAvailableActions: (view: DuelView): readonly DuelCommand[] =>
    view.hand.map((card) => ({ type: 'PLAY', card })),
  getGameResult(state: DuelState): GameResult | null {
    const winner = state.players.find((id) => (state.wins[id] ?? 0) >= 2);
    return winner === undefined ? null : { winners: [winner] };
  },
});

const duelModel: SearchModel<DuelState, DuelCommand, DuelView> = {
  game: duel,
  determinize(view, playerId, random: Random): DuelState {
    const known = new Set([
      ...view.hand,
      ...view.seen,
      ...(view.played === null ? [] : [view.played]),
    ]);
    const unknown = random.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((card) => !known.has(card)));
    const opponent = other(view, playerId);
    const rounds = view.seen.length / 2;
    // The opponent holds one card less after playing to this round.
    const count = 3 - rounds - (view.played === null ? 0 : 1);
    return {
      players: view.players,
      hands: { [playerId]: view.hand, [opponent]: unknown.slice(0, count) },
      hidden: unknown.slice(count),
      leader: view.leader,
      played: view.played,
      wins: view.wins,
      seen: view.seen,
    };
  },
};

type PlayableGame<State, Command extends GameCommand, View> = Pick<
  GameDefinition<State, Command, GameEvent, View, NoOptions>,
  | 'setup'
  | 'getGameResult'
  | 'getActivePlayers'
  | 'getPlayerView'
  | 'getAvailableActions'
  | 'transition'
>;

/** Plays one match between two agents, and returns the winner. */
async function play<State, Command extends GameCommand, View>(
  game: PlayableGame<State, Command, View>,
  agents: Readonly<Record<PlayerId, PlayerAgent<View, Command>>>,
  seed: string,
): Promise<PlayerId> {
  const players = ['a', 'b'];
  let state = game.setup({ players, options: {}, random: createRandom(`${seed}-setup`) });
  const randoms = Object.fromEntries(players.map((id) => [id, createRandom(`${seed}-${id}`)]));
  for (let step = 0; step < 100; step++) {
    const result = game.getGameResult(state);
    if (result) return result.winners[0] ?? '';
    const actor = game.getActivePlayers(state)[0] ?? '';
    const view = game.getPlayerView(state, actor);
    const agent = agents[actor];
    if (!agent) throw new Error(`Nobody plays as "${actor}".`);
    const command = await agent.chooseCommand({
      playerId: actor,
      view,
      actions: game.getAvailableActions?.(view, actor) ?? [],
      random: randoms[actor] ?? createRandom(seed),
    });
    const next = game.transition(state, command, {
      playerId: actor,
      random: createRandom(`${seed}-${String(step)}`),
    });
    if (!next.ok) throw new Error(next.error.message);
    state = next.state;
  }
  throw new Error('The match did not end.');
}

describe('the ISMCTS plugin', () => {
  it('has a valid manifest', () => {
    expect(parsePluginManifest(manifest)).toMatchObject({ ok: true, manifest: { id: 'ismcts' } });
  });

  it('finds the winning move of a game without secrets', async () => {
    // With 10 sticks, taking 2 leaves a multiple of 4, which always wins.
    const command = await searchCommand(
      nimModel,
      { iterations: 2000 },
      {
        playerId: 'a',
        view: nim.setup({ players: ['a', 'b'], options: {}, random: createRandom('x') }),
        actions: [1, 2, 3].map((count) => ({ type: 'TAKE', count })),
        random: createRandom('search'),
      },
    );
    expect(command).toEqual({ type: 'TAKE', count: 2 });
  });

  it('makes the same choice with the same random numbers', async () => {
    const agent = createSearchAgent(duelModel, { iterations: 200 });
    const view = duel.getPlayerView(
      duel.setup({ players: ['a', 'b'], options: {}, random: createRandom('same') }),
      'a',
    );
    const choose = () =>
      agent.chooseCommand({
        playerId: 'a',
        view,
        actions: view.hand.map((card) => ({ type: 'PLAY', card })),
        random: createRandom('player'),
      });
    expect(await choose()).toEqual(await choose());
  });

  it('beats a random player in a game of skill', async () => {
    const search = createSearchAgent(nimModel, { iterations: 300 });
    let wins = 0;
    for (let match = 0; match < 20; match++) {
      const [searcher, random] = match % 2 === 0 ? ['a', 'b'] : ['b', 'a'];
      const winner = await play(
        nim,
        { [searcher]: search, [random]: randomAgent },
        `nim-${String(match)}`,
      );
      if (winner === searcher) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(18);
  });

  it('wins most matches with hidden cards against a random player', async () => {
    const search = createSearchAgent(duelModel, { iterations: 100 });
    let wins = 0;
    const matches = 100;
    for (let match = 0; match < matches; match++) {
      // The search plays first in half of the matches.
      const [searcher, random] = match % 2 === 0 ? ['a', 'b'] : ['b', 'a'];
      const winner = await play(
        duel,
        { [searcher]: search, [random]: randomAgent },
        `duel-${String(match)}`,
      );
      if (winner === searcher) wins++;
    }
    // Luck decides most of this game: a player who always takes the round when possible wins about
    // 53% against random.
    expect(wins).toBeGreaterThan(matches * 0.55);
  });
});
