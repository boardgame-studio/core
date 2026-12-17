import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  accept,
  defineGame,
  noOptions,
  reject,
  z,
  type CommandContext,
  type GameResult,
  type PlayerId,
  type Random,
  type TransitionResult,
} from '../src/index.js';

interface State {
  deck: readonly string[];
  hands: Readonly<Record<PlayerId, readonly string[]>>;
}
const commandSchema = z.object({ type: z.literal('DRAW_CARD') });
type Command = z.infer<typeof commandSchema>;
interface CardDrawn {
  type: 'CARD_DRAWN';
  playerId: PlayerId;
  card: string;
}
interface CardDrawnBySomeone {
  type: 'CARD_DRAWN';
  playerId: PlayerId;
}

const random: Random = { integer: (min) => min };

const game = defineGame({
  id: 'draw',
  version: 1,
  players: { min: 2, max: 2 },
  optionsSchema: noOptions,
  commandSchema,
  setup: (): State => ({ deck: ['QS', 'AH'], hands: { ana: [], boris: [] } }),
  getActivePlayers: ({ hands }: State) => Object.keys(hands),
  transition: (
    { deck, hands }: State,
    _command: Command,
    { playerId }: CommandContext,
  ): TransitionResult<State, CardDrawn> => {
    const [card, ...rest] = deck;
    if (card === undefined) return reject('DECK_EMPTY', 'The deck is empty.', { cards: 0 });
    return accept(
      { deck: rest, hands: { ...hands, [playerId]: [...(hands[playerId] ?? []), card] } },
      [{ type: 'CARD_DRAWN', playerId, card }],
    );
  },
  getPlayerView: ({ hands }: State, playerId): readonly string[] => hands[playerId] ?? [],
  getPlayerEvent: (event: CardDrawn, playerId): CardDrawn | CardDrawnBySomeone =>
    event.playerId === playerId ? event : { type: 'CARD_DRAWN', playerId: event.playerId },
  getGameResult: (): GameResult | null => null,
});

describe('command schema', () => {
  it('accepts a valid command and rejects everything else', () => {
    expect(game.commandSchema.safeParse({ type: 'DRAW_CARD' }).success).toBe(true);
    for (const command of [{ type: 'STEAL_CARD' }, {}, null, 'DRAW_CARD']) {
      expect(game.commandSchema.safeParse(command).success).toBe(false);
    }
  });
});

describe('transition results', () => {
  const context: CommandContext = { playerId: 'ana', random };

  it('shows each player only what they may know about an event', () => {
    const result = game.transition({ deck: ['QS'], hands: {} }, { type: 'DRAW_CARD' }, context);
    if (!result.ok) throw new Error('Expected the command to be accepted');
    const [event] = result.events;
    if (!event) throw new Error('Expected an event');
    expect(game.getPlayerEvent(event, 'ana')).toEqual({
      type: 'CARD_DRAWN',
      playerId: 'ana',
      card: 'QS',
    });
    expect(game.getPlayerEvent(event, 'boris')).toEqual({ type: 'CARD_DRAWN', playerId: 'ana' });
  });

  it('explains why a command is refused', () => {
    expect(game.transition({ deck: [], hands: {} }, { type: 'DRAW_CARD' }, context)).toEqual({
      ok: false,
      error: { code: 'DECK_EMPTY', message: 'The deck is empty.', details: { cards: 0 } },
    });
  });

  it('leaves out missing events and details', () => {
    expect(accept(1)).toEqual({ ok: true, state: 1, events: [] });
    const refused = reject('NO', 'No.');
    expect(refused.ok ? null : Object.keys(refused.error)).toEqual(['code', 'message']);
  });

  it('separates success from failure in the types', () => {
    const result = accept<number, CardDrawn>(1);
    if (result.ok) expectTypeOf(result.state).toBeNumber();
    // @ts-expect-error the state exists only after a check of `ok`
    expect(result.state).toBe(1);
  });
});
