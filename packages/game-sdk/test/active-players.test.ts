import { describe, expect, it } from 'vitest';
import {
  accept,
  defineGame,
  noOptions,
  z,
  type CommandContext,
  type GameDefinition,
  type GameResult,
  type PlayerId,
  type Random,
  type SetupContext,
  type TransitionResult,
} from '../src/index.js';

type Choices = Readonly<Record<PlayerId, string>>;
interface State {
  players: readonly PlayerId[];
  choices: Choices;
}
const commandSchema = z.object({ type: z.literal('CHOOSE'), card: z.string() });
type Choose = z.infer<typeof commandSchema>;
interface Chosen {
  type: 'CHOSEN';
  playerId: PlayerId;
}

const random: Random = { integer: (min) => min };
const waiting = ({ players, choices }: State) =>
  players.filter((playerId) => !Object.hasOwn(choices, playerId));

const rules = {
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: noOptions,
  commandSchema,
  setup: ({ players }: SetupContext<unknown>): State => ({ players, choices: {} }),
  transition: (
    state: State,
    { card }: Choose,
    { playerId }: CommandContext,
  ): TransitionResult<State, Chosen> =>
    accept({ ...state, choices: { ...state.choices, [playerId]: card } }, [
      { type: 'CHOSEN', playerId },
    ]),
  getPlayerView: ({ choices }: State, playerId: PlayerId) => choices[playerId] ?? null,
  getPlayerEvent: (event: Chosen) => event,
  getGameResult: (state: State): GameResult | null =>
    waiting(state).length === 0 ? { winners: state.players } : null,
};

/** One player chooses after the other, as in most games with turns. */
const sequential = defineGame({
  ...rules,
  id: 'sequential',
  getActivePlayers: (state) => waiting(state).slice(0, 1),
});

/** All players choose at once, as in the passing phase of Hearts. */
const simultaneous = defineGame({ ...rules, id: 'simultaneous', getActivePlayers: waiting });

function start(game: GameDefinition<State, Choose, Chosen, string | null, unknown>): State {
  return game.setup({ players: ['ana', 'boris', 'ceca'], options: {}, random });
}

function choose(
  game: GameDefinition<State, Choose, Chosen, string | null, unknown>,
  state: State,
  playerId: PlayerId,
): State {
  const result = game.transition(state, { type: 'CHOOSE', card: 'QS' }, { playerId, random });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

describe('active players', () => {
  it('names one player at a time in a game with turns', () => {
    let state = start(sequential);
    expect(sequential.getActivePlayers(state)).toEqual(['ana']);
    state = choose(sequential, state, 'ana');
    expect(sequential.getActivePlayers(state)).toEqual(['boris']);
  });

  it('names every player who still has to choose, in any order', () => {
    let state = start(simultaneous);
    expect(simultaneous.getActivePlayers(state)).toEqual(['ana', 'boris', 'ceca']);
    state = choose(simultaneous, state, 'boris');
    expect(simultaneous.getActivePlayers(state)).toEqual(['ana', 'ceca']);
    state = choose(simultaneous, choose(simultaneous, state, 'ceca'), 'ana');
    expect(simultaneous.getActivePlayers(state)).toEqual([]);
    expect(simultaneous.getGameResult(state)).not.toBeNull();
  });
});

describe('the acting player', () => {
  it('comes from the context, even when the payload names someone else', () => {
    const command = simultaneous.commandSchema.parse({
      type: 'CHOOSE',
      card: 'QS',
      playerId: 'boris',
    });
    expect(command).not.toHaveProperty('playerId');
    const result = simultaneous.transition(start(simultaneous), command, {
      playerId: 'ana',
      random,
    });
    expect(result).toMatchObject({ ok: true, state: { choices: { ana: 'QS' } } });
  });

  it('cannot be part of a command type', () => {
    const withPlayer = z.object({ type: z.literal('CHOOSE'), playerId: z.string() });
    // @ts-expect-error a command must not contain playerId
    defineGame({ ...rules, id: 'x', getActivePlayers: waiting, commandSchema: withPlayer });
  });
});
