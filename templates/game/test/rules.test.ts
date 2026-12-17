import { createRandom, parseManifest, type SeededRandom } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import manifest from '../game.json' with { type: 'json' };
import game, { type Command, type State } from '../src/rules/index.js';

function start(random: SeededRandom, target = 20): State {
  const options = game.optionsSchema.parse({ target });
  return game.setup({ players: ['ana', 'boris'], options, random });
}

/** Returns a generator whose next roll is the given value. */
function randomThatRolls(value: number): SeededRandom {
  for (let seed = 0; seed < 1000; seed++) {
    if (createRandom(`seed-${seed}`).integer(1, 6) === value) return createRandom(`seed-${seed}`);
  }
  throw new Error(`No seed rolls ${value}.`);
}

function send(state: State, type: Command['type'], random: SeededRandom): State {
  const [playerId = ''] = game.getActivePlayers(state);
  const result = game.transition(state, { type }, { playerId, random });
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

describe('pig', () => {
  it('adds a roll to the points at risk, and HOLD keeps them', () => {
    const random = randomThatRolls(5);
    const rolled = send(start(random), 'ROLL', random);
    expect(rolled).toMatchObject({ atRisk: 5, turns: { current: 'ana' } });
    expect(send(rolled, 'HOLD', random)).toMatchObject({
      atRisk: 0,
      scores: { ana: 5, boris: 0 },
      turns: { current: 'boris' },
    });
  });

  it('loses the points of the turn with a 1', () => {
    const random = randomThatRolls(1);
    const state = { ...start(random), atRisk: 12 };
    expect(send(state, 'ROLL', random)).toMatchObject({
      atRisk: 0,
      scores: { ana: 0 },
      turns: { current: 'boris' },
    });
  });

  it('refuses to hold before the first roll', () => {
    const random = createRandom('hold');
    const result = game.transition(start(random), { type: 'HOLD' }, { playerId: 'ana', random });
    expect(result).toMatchObject({ ok: false, error: { code: 'NOTHING_TO_KEEP' } });
  });

  it('plays a whole match, and the same seed gives the same match', () => {
    const play = () => {
      const random = createRandom('match');
      let state = start(random);
      for (let turn = 0; turn < 1000 && game.getGameResult(state) === null; turn++) {
        const [playerId = ''] = game.getActivePlayers(state);
        const actions = game.getAvailableActions?.(game.getPlayerView(state, playerId), playerId);
        state = send(state, random.pick(actions ?? []).type, random);
      }
      return state;
    };
    const end = play();
    expect(game.getGameResult(end)?.winners).toHaveLength(1);
    expect(game.getActivePlayers(end)).toEqual([]);
    expect(play()).toEqual(end);
  });

  it('has a valid manifest', () => {
    expect(parseManifest(manifest)).toMatchObject({ ok: true });
  });
});
