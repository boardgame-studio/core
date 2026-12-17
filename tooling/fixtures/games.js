import heartsAdapter from '@boardgame-studio/example-hearts/presentation';
import hearts from '@boardgame-studio/example-hearts/rules';
import owareAdapter from '@boardgame-studio/example-oware/presentation';
import oware from '@boardgame-studio/example-oware/rules';
import ticTacToeAdapter from '@boardgame-studio/example-tic-tac-toe/presentation';
import ticTacToe from '@boardgame-studio/example-tic-tac-toe/rules';
import { buildModel } from '@boardgame-studio/presentation-sdk';
import { createTestMatch } from '@boardgame-studio/testkit';

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const NAMES = { ana: 'Ana', boris: 'Boris', ceca: 'Ceca', dejan: 'Dejan' };

/** Shows a match to one player. With a command, it also shows what the command changes. */
function capture(
  description,
  match,
  adapter,
  { playerId, screen = DESKTOP, interaction = adapter.initialInteraction, command },
) {
  const { session } = match;
  const createInput = () => ({
    playerId,
    view: match.view(playerId),
    actions: session.getAvailableActions(playerId),
    interaction,
    pendingCommand: null,
    activePlayers: session.activePlayers,
    result: session.result,
    names: Object.fromEntries(session.players.map((id) => [id, NAMES[id]])),
    screen,
  });
  const build = () => buildModel(adapter, createInput(), session.revision);
  if (!command) return { description, screen, previous: null, model: build(), effect: null };

  const previous = build();
  match.play(command);
  const input = createInput();
  const model = build();
  const events = session.getPlayerEvents(match.events, playerId);
  const effect = adapter.mapEvents(events, { previous, next: model, input });
  return { description, screen, previous, model, effect };
}

const mark = (cell) => ({ type: 'PLACE_MARK', cell });
const sow = (house) => ({ type: 'SOW', house });

function startHearts() {
  return createTestMatch(hearts, { seed: 'fixture' });
}

/** Plays the first trick, without its last card. */
function startTrick() {
  const match = startHearts();
  for (const id of match.session.players) {
    match.send(id, { type: 'PASS_CARDS', cards: match.state.hands[id].slice(0, 3) });
  }
  const playFirst = () => {
    const [id] = match.session.activePlayers;
    return match.session.getAvailableActions(id)[0];
  };
  for (let card = 0; card < 3; card++) match.play(playFirst());
  return { match, command: playFirst() };
}

export function createGameFixtures() {
  const trick = startTrick();
  const heartsStart = startHearts();
  return {
    'tic-tac-toe-middle': capture(
      'Tic-tac-toe after two moves.',
      createTestMatch(ticTacToe).play(mark(4), mark(0)),
      ticTacToeAdapter,
      { playerId: 'ana' },
    ),
    'tic-tac-toe-win': capture(
      'The last move of Tic-tac-toe. A mark appears, and the winning line is highlighted.',
      createTestMatch(ticTacToe).play(mark(0), mark(3), mark(1), mark(4)),
      ticTacToeAdapter,
      { playerId: 'ana', command: mark(2) },
    ),
    'oware-capture': capture(
      'Oware on a phone. Seeds move from house to house, and then to a store.',
      createTestMatch(oware, {
        from: (state) => ({
          ...state,
          houses: [4, 4, 0, 1, 5, 3, 4, 2, 1, 5, 4, 3],
          captured: { ana: 7, boris: 5 },
          positions: [],
        }),
      }),
      owareAdapter,
      { playerId: 'ana', screen: PHONE, command: sow(5) },
    ),
    'hearts-pass': capture(
      'Hearts on a phone. The player has marked three cards.',
      heartsStart,
      heartsAdapter,
      {
        playerId: 'ana',
        screen: PHONE,
        interaction: heartsStart.state.hands.ana.slice(0, 3),
      },
    ),
    'hearts-trick': capture(
      'The last card of a trick in Hearts. The card moves to the table.',
      trick.match,
      heartsAdapter,
      { playerId: trick.match.session.activePlayers[0], command: trick.command },
    ),
  };
}
