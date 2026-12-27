import {
  wrapMessage,
  type FromGame,
  type GameInfo,
  type MatchReport,
  type MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { expect, it, onTestFinished } from 'vitest';
import { GameConnection } from '../../src/game/game-connection.js';
import { changeSound } from '../../src/sound/volumes.js';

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

const report: MatchReport = {
  revision: 0,
  state: {},
  views: {},
  before: null,
  saved: {} as MatchReport['saved'],
  sights: [],
  log: [],
  activePlayers: [],
  actions: {},
  result: null,
  viewer: 'player-1',
  lesson: null,
  undoableSteps: 0,
  isPaused: false,
  usesSound: true,
  replay: null,
};

/** A connection to a page that only notes the matches that it is asked for. */
function connect() {
  const connection = new GameConnection('1234', 'pig', 'pig');
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const page = frame.contentWindow;
  if (!page) throw new Error('The frame has no page.');
  const starts: unknown[] = [];
  const sounds: unknown[] = [];
  page.postMessage = (data: { message: { type: string; sound?: unknown } }) => {
    if (data.message.type === 'start') starts.push(data.message);
    if (data.message.type === 'sound') sounds.push(data.message.sound);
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
  return { connection, starts, sounds, say };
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

it('sends the volumes with a match, and a change only to a game that uses sound', () => {
  const { connection, starts, sounds, say } = connect();
  onTestFinished(() => {
    localStorage.removeItem('bgs:sound');
  });
  say({ type: 'ready', game });
  connection.start(settings);
  expect(starts).toMatchObject([{ sound: { effects: 0.8, music: 0.4 } }]);
  say({ type: 'started' });
  say({ type: 'match', match: { ...report, usesSound: false } });
  changeSound({ isOn: false });
  expect(sounds).toEqual([]);
  // It hears what has changed since the start.
  say({ type: 'match', match: { ...report, usesSound: true } });
  expect(sounds).toEqual([{ effects: 0, music: 0 }]);
  changeSound({ isOn: true, music: 0.1 });
  expect(sounds.at(-1)).toEqual({ effects: 0.8, music: 0.1 });
  localStorage.setItem('bgs:sound', '{ "music": "loud"');
  connection.resume();
  expect(starts.at(-1)).toMatchObject({ sound: { effects: 0.8, music: 0.4 } });
});
