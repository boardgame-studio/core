import {
  wrapMessage,
  type FromGame,
  type GameInfo,
  type MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { expect, it, onTestFinished } from 'vitest';
import { GameConnection } from '../../src/game/game-connection.js';

const game: GameInfo = {
  id: 'pig',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: null,
  colors: [],
  bots: [],
  tutorial: null,
  renderers: [{ name: 'Table', kind: 'browser' }],
};
const settings: MatchSettings = {
  seats: [
    { name: 'Ana', bot: null },
    { name: 'Ben', bot: null },
  ],
  options: {},
  seed: 'one',
};

/** A connection to a page that only notes the matches that it is asked for. */
function connect() {
  const connection = new GameConnection('1234', 'pig', 'pig');
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const page = frame.contentWindow;
  if (!page) throw new Error('The frame has no page.');
  const starts: unknown[] = [];
  page.postMessage = (data: { message: { type: string } }) => {
    if (data.message.type === 'start') starts.push(data.message);
  };
  const detach = connection.attach(frame);
  onTestFinished(() => {
    detach();
    frame.remove();
  });
  const say = (message: FromGame) => {
    const { origin } = new URL(connection.getState().url);
    const data = wrapMessage(message);
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: page }));
  };
  return { connection, starts, say };
}

it('starts a match that was asked for while the page loads', () => {
  const { connection, starts, say } = connect();
  say({ type: 'ready', game });
  connection.replacePage();
  // The new page does not hear it yet.
  connection.start(settings);
  starts.length = 0;
  say({ type: 'ready', game });
  expect(starts).toMatchObject([{ settings }]);
  say({ type: 'started' });
  expect(connection.getState().settings).toEqual(settings);
});

it('does not repeat a match that made the page stuck', () => {
  const { connection, starts, say } = connect();
  say({ type: 'ready', game });
  connection.start(settings);
  starts.length = 0;
  connection.replacePage();
  say({ type: 'ready', game });
  expect(starts).toEqual([]);
  expect(connection.getState().settings).toBeNull();
});
