import { reject, SPECTATOR_ID } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { checkGame, checkInvariants, checkPrivacy } from '../src/index.js';
import { findText } from '../src/check-privacy.js';
import { privacy, secretGame, type Event, type State, type View } from './secret-game.js';

const countCards = ({ hands, table }: State) => Object.values(hands).flat().length + table.length;

describe('checkInvariants', () => {
  it('accepts rules that always hold', () => {
    checkInvariants(secretGame, {
      invariants: {
        'each player starts with two cards': (state, players) =>
          countCards(state) === 2 * players.length,
      },
    });
  });

  it('says which rule broke, and how to find the moment again', () => {
    const check = () => {
      checkInvariants(secretGame, {
        seed: 'broken',
        invariants: { 'the table has room': ({ table }) => table.length < 3 },
      });
    };
    expect(check).toThrow(
      /^This is not true anymore: the table has room\.\nRevision: 3\nLast command: \{"type":"PLAY","card":"\w+"\} from ana\nSeed: broken-0\nPlayers: ana, boris$/,
    );
  });

  it('checks the start of the match, and every number of players', () => {
    const counts = new Set<number>();
    const revisions = new Set<number>();
    checkInvariants(secretGame, {
      matches: 4,
      invariants: {
        seen: ({ table }, players) => {
          counts.add(players.length);
          revisions.add(table.length);
          return true;
        },
      },
    });
    expect([...counts]).toEqual([2, 3]);
    expect([...revisions]).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('reports a match that does not end', () => {
    expect(() => {
      checkInvariants(secretGame, { invariants: {}, maxCommands: 2 });
    }).toThrow(/did not end within 2 commands/);
  });
});

describe('checkPrivacy', () => {
  it('accepts a game without leaks', () => {
    checkPrivacy(secretGame, privacy);
  });

  it.each([
    [
      'a view',
      { getPlayerView: (state: State) => state as unknown as View },
      /can see the secret "\w+" in "view\.hands\.\w+\[0\]"/,
    ],
    [
      'an event',
      { getPlayerEvent: (event: Event) => event },
      /can see the secret "\w+" in "events\[0\]\.nextCard"/,
    ],
    [
      'the name of a property',
      {
        getPlayerView: (state: State, playerId: string) => ({
          ...secretGame.getPlayerView(state, playerId),
          owners: Object.fromEntries(
            Object.values(state.hands).flatMap((h) => h.map((c) => [c, 1])),
          ),
        }),
      },
      /in "view\.owners\.\w+"/,
    ],
    [
      'an error',
      {
        transition: (...[state, command, context]: Parameters<typeof secretGame.transition>) => {
          const result = secretGame.transition(state, command, context);
          if (result.ok) return result;
          const owner = Object.keys(state.hands).find((id) =>
            state.hands[id]?.includes(command.card),
          );
          return owner === undefined ? result : reject('NOT_IN_HAND', `${command.card} is taken.`);
        },
      },
      /can see the secret "\w+" in "errors\[\d+\]\.message"/,
    ],
    [
      'a number',
      {
        getPlayerView: (state: State, playerId: string) => ({
          ...secretGame.getPlayerView(state, playerId),
          bonus: state.bonus,
        }),
      },
      /can see a secret in "view\.bonus"\. It changes from \d+ to \d+ when only secrets change/,
    ],
  ])('finds a leak in %s', (_name, change, message) => {
    expect(() => {
      checkPrivacy({ ...secretGame, ...change }, privacy);
    }).toThrow(message);
  });

  it('accepts other secrets for events', () => {
    const shown = { ...secretGame, getPlayerEvent: (event: Event) => event };
    checkPrivacy(shown, { ...privacy, eventSecrets: () => [] });
    expect(() => {
      checkPrivacy(secretGame, { ...privacy, eventSecrets: ({ card }) => [card] });
    }).toThrow(/in "events\[0\]\.card"/);
  });

  describe('for spectators', () => {
    const publicView = (state: State) => secretGame.getPlayerView(state, SPECTATOR_ID);
    const publicEvent = ({ type, card }: Event): Event => ({ type, card });
    const watched = { ...secretGame, spectators: { getView: publicView, getEvent: publicEvent } };

    it('accepts a view with nothing of one player', () => {
      checkPrivacy(watched, privacy);
      checkGame(watched, privacy);
    });

    it.each([
      [
        // Ana knows her own cards, but Boris does not.
        'what only one player knows',
        {
          getView: (state: State) => secretGame.getPlayerView(state, 'ana'),
          getEvent: publicEvent,
        },
        /spectator can see the secret "\w+" in "view\.hands\.ana/,
      ],
      [
        'an event',
        { getView: publicView, getEvent: (event: Event) => event },
        /spectator can see the secret "\w+" in "events\[0\]\.nextCard"/,
      ],
      [
        'a number',
        {
          getView: (state: State) => ({ ...publicView(state), bonus: state.bonus }),
          getEvent: publicEvent,
        },
        /spectator can see a secret in "view\.bonus"/,
      ],
    ])('finds %s', (_name, spectators, message) => {
      expect(() => {
        checkPrivacy({ ...secretGame, spectators }, privacy);
      }).toThrow(message);
    });
  });

  it('refuses rules that describe no secret', () => {
    expect(() => {
      checkPrivacy(secretGame, {});
    }).toThrow(/never described a secret/);
  });
});

describe('findText', () => {
  it('finds whole words only', () => {
    expect(findText({ phase: 'PASS' }, ['AS'])).toBeNull();
    expect(findText(['x', { id: 'PASS card-AS' }], ['AS'])).toEqual({
      path: '[1].id',
      secret: 'AS',
    });
    expect(findText({ a: { AS: 1 } }, ['AS'])).toEqual({ path: 'a.AS', secret: 'AS' });
    expect(findText('', [''])).toBeNull();
  });
});
