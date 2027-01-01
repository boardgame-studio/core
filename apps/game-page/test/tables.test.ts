import game from '@boardgame-studio/core-test-games/marks';
import { createSession } from '@boardgame-studio/core-engine';
import { PlatformError, randomBot, reject, SPECTATOR_ID } from '@boardgame-studio/sdk';
import {
  createSoundControl,
  RENDERER_PROTOCOL_VERSION,
  type RendererUpdate,
} from '@boardgame-studio/renderer-protocol';
import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { afterEach, describe, expect, it } from 'vitest';
import type { AnyGame, AnyRenderer } from '../src/game-modules.js';
import { openMatchTable, prepareMatch, type MatchTableOptions } from '../src/match-table.js';
import { openReplayTable, prepareReplay } from '../src/replay-table.js';

const colors = [
  { id: 'red', name: 'Red', value: '#e53935' },
  { id: 'blue', name: 'Blue', value: '#1e88e5' },
  { id: 'green', name: 'Green', value: '#43a047' },
];

const anyGame = game as unknown as AnyGame;
const settings: MatchSettings = {
  seats: [
    { name: 'Ana', bot: null },
    { name: 'Boris', bot: null },
  ],
  options: {},
  seed: 'tables',
};

/** Lets the runtime and the renderer exchange their messages. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A renderer that keeps every update, and reports each one as shown at once. */
function createRenderer(isSlow = false) {
  const updates: RendererUpdate[] = [];
  const host = {
    getAnimationSpeed: () => 0,
    reportShown: undefined as ((revision: number) => void) | undefined,
  };
  const renderer: AnyRenderer = {
    protocol: RENDERER_PROTOCOL_VERSION,
    start({ getAnimationSpeed }, session) {
      Object.assign(host, { getAnimationSpeed, reportShown: session.reportShown });
      const remove = session.onMessage((message) => {
        if (message.type !== 'update') return;
        updates.push(message);
        if (!isSlow) session.reportShown(message.revision);
      });
      return Promise.resolve({
        stop: () => {
          remove();
          return Promise.resolve();
        },
      });
    },
  };
  return { renderer, updates, host };
}

const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

function prepare(gameOfTable: AnyGame = anyGame, isSlow = false) {
  const { renderer, updates, host } = createRenderer(isSlow);
  const reports: MatchReport[] = [];
  const errors: unknown[] = [];
  const options: MatchTableOptions = {
    stage: {} as HTMLElement,
    label: 'Marks',
    commit: null,
    game: gameOfTable,
    colors,
    renderer,
    describeEvent: null,
    bots: new Map([['Random', { id: 'Random', name: 'Random', bot: randomBot }]]),
    assets: {},
    soundControl: createSoundControl(),
    onChange: (report) => reports.push(report),
    onNotice: () => undefined,
    onError: (error) => errors.push(error),
  };
  const lastReport = () => reports.at(-1);
  const lastUpdate = () => updates.at(-1);
  return { options, reports, updates, errors, host, lastReport, lastUpdate };
}

async function openMatch(
  table: ReturnType<typeof prepare>,
  start: Partial<Parameters<typeof prepareMatch>[1]> = {},
  { viewer = null as string | null, isPaused = false } = {},
) {
  const prepared = prepareMatch(table.options, { settings, from: null, ...start });
  const match = await openMatchTable(table.options, prepared, { viewer, isPaused });
  closers.push(() => match.close());
  await settle();
  return { match, prepared };
}

/** A saved match of three moves. */
function saveThreeMoves() {
  const session = createSession(game, { players: ['player-1', 'player-2'], seed: 'saved' });
  for (const [player, cell] of [
    ['player-1', 0],
    ['player-2', 4],
    ['player-1', 8],
  ] as const) {
    const result = session.submit(player, { type: 'PLACE_MARK', cell });
    if (!result.ok) throw new Error(result.error.message);
  }
  return session.save();
}

describe('the colors of the pieces', () => {
  const choose = (...ids: (string | undefined)[]): MatchSettings => ({
    ...settings,
    seats: settings.seats.map((seat, index) => {
      const color = ids[index];
      return color === undefined ? seat : { ...seat, color };
    }),
  });

  it('reach the client, and who chose none gets a free one', async () => {
    const table = prepare();
    await openMatch(table, { settings: choose(undefined, 'red') });
    expect(table.lastUpdate()?.colors).toMatchObject({
      'player-1': { id: 'blue' },
      'player-2': { id: 'red' },
    });
  });

  it('are refused when two players have the same one', () => {
    const { options } = prepare();
    expect(() => prepareMatch(options, { settings: choose('red', 'red'), from: null })).toThrow(
      'Two players chose the color "red".',
    );
  });

  it('are the same in a replay, also after the game lost one of them', async () => {
    const table = prepare();
    const message = {
      type: 'replay' as const,
      settings: choose('green', 'pink'),
      saved: saveThreeMoves(),
      revision: 0,
      viewer: null,
      renderer: null,
    };
    const replay = await openReplayTable(table.options, prepareReplay(table.options, message));
    closers.push(() => replay.close());
    await settle();
    expect(table.lastUpdate()?.colors).toMatchObject({
      'player-1': { id: 'green' },
      'player-2': { id: 'red' },
    });
  });
});

describe('the match table', () => {
  it('starts a new match with the seats of the settings', async () => {
    const table = prepare();
    const { prepared } = await openMatch(table);
    expect(prepared.session.players).toEqual(['player-1', 'player-2']);
    expect(prepared.names).toEqual({ 'player-1': 'Ana', 'player-2': 'Boris' });
    expect(table.lastReport()).toMatchObject({ revision: 0, viewer: 'player-1', replay: null });
    expect(table.lastReport()?.actions['player-1']).toHaveLength(9);
    expect(table.lastReport()?.actions['player-2']).toEqual([]);
    expect(table.lastUpdate()).toMatchObject({ playerId: 'player-1', revision: 0 });
    expect(table.lastUpdate()?.names).toEqual(prepared.names);
  });

  it('plays a command of any seat, follows the turns, and refuses an illegal command', async () => {
    const table = prepare();
    const { match } = await openMatch(table);
    expect(match.submit('player-1', { type: 'PLACE_MARK', cell: 4 })).toBeNull();
    await settle();
    expect(table.lastReport()).toMatchObject({ revision: 1, viewer: 'player-2' });
    // The change goes to the player who looked, and then the screen moves on without events.
    const atOne = table.updates.filter(({ revision }) => revision === 1);
    expect(atOne.map(({ playerId }) => playerId)).toEqual(['player-1', 'player-2']);
    expect(atOne[0]?.events.length).toBeGreaterThan(0);
    expect(atOne[1]?.events).toEqual([]);
    expect(match.submit('player-2', { type: 'PLACE_MARK', cell: 4 })).toMatchObject({
      code: expect.any(String) as unknown,
    });
    expect(table.errors).toEqual([]);
  });

  it('keeps the picture of one player when the developer chooses it', async () => {
    const table = prepare();
    const { match } = await openMatch(table);
    match.setViewer('player-2');
    await settle();
    expect(table.lastReport()?.viewer).toBe('player-2');
    expect(table.lastUpdate()).toMatchObject({ playerId: 'player-2', actions: [] });
  });

  it('shows what a spectator sees', async () => {
    const table = prepare();
    const { match } = await openMatch(table);
    match.setViewer(SPECTATOR_ID);
    await settle();
    expect(table.lastUpdate()).toMatchObject({ playerId: SPECTATOR_ID, actions: [] });
    expect(Object.keys(table.lastReport()?.views ?? {})).toContain(SPECTATOR_ID);
  });

  it('pauses the computer players when the developer takes back a move', async () => {
    const table = prepare();
    const seats = [settings.seats[0], { name: 'Bot', bot: 'Random' }];
    const { match } = await openMatch(table, { settings: { ...settings, seats } as MatchSettings });
    match.submit('player-1', { type: 'PLACE_MARK', cell: 0 });
    match.undo();
    await settle();
    expect(table.lastReport()).toMatchObject({ isPaused: true, activePlayers: ['player-1'] });
    expect(table.lastUpdate()).toMatchObject({ playerId: 'player-1' });
  });

  it('refuses a seat with a computer player that the game does not have', () => {
    const table = prepare();
    const seats = [{ name: 'Bot', bot: 'Clever' }, settings.seats[1]];
    const start = () =>
      prepareMatch(table.options, {
        settings: { ...settings, seats } as MatchSettings,
        from: null,
      });
    expect(start).toThrow(PlatformError);
    expect(start).toThrow(/no bot with the ID "Clever"/);
  });

  it('continues a saved match exactly where it was', async () => {
    const table = prepare();
    const saved = saveThreeMoves();
    await openMatch(table, { from: { saved, how: 'load' } });
    expect(table.lastReport()).toMatchObject({ revision: 3, viewer: 'player-2' });
  });

  it('says so when the rules have changed and the saved match plays only in part', () => {
    const changed = { ...anyGame, transition: () => reject('CHANGED', 'The rules changed.') };
    const table = prepare(changed);
    const prepared = prepareMatch(table.options, {
      settings,
      from: { saved: saveThreeMoves(), how: 'repeat' },
    });
    expect(prepared.session.revision).toBe(0);
    expect(prepared.notice).toMatch(/continues from revision 0 of 3/);
  });
});

describe('the replay table', () => {
  async function openReplay(revision: number, viewer: string | null = null, isSlow = false) {
    const table = prepare(anyGame, isSlow);
    const message = {
      type: 'replay' as const,
      settings,
      saved: saveThreeMoves(),
      revision,
      viewer,
      renderer: null,
    };
    const replay = await openReplayTable(table.options, prepareReplay(table.options, message));
    closers.push(() => replay.close());
    await settle();
    return { table, replay };
  }

  it('shows a revision, with events only after a single step forward', async () => {
    const { table, replay } = await openReplay(0);
    expect(table.lastUpdate()).toMatchObject({ revision: 0, events: [], actions: [] });
    await replay.show(1, 1);
    expect(table.lastUpdate()?.revision).toBe(1);
    expect(table.lastUpdate()?.events.length).toBeGreaterThan(0);
    expect(table.lastUpdate()?.actions).toEqual([]);
    await replay.show(3, 1);
    expect(table.lastUpdate()).toMatchObject({ revision: 3, events: [] });
    expect(table.lastReport()).toMatchObject({ revision: 3, actions: {}, undoableSteps: 0 });
    expect(table.lastReport()?.replay?.lastRevision).toBe(3);
  });

  it('hurries through what it has left already', async () => {
    const { table, replay } = await openReplay(0, null, true);
    const { host } = table;
    host.reportShown?.(0);
    void replay.show(1, 2);
    expect(host.getAnimationSpeed()).toBe(2);
    // The animation of the first move still runs.
    void replay.show(2, 2);
    expect(host.getAnimationSpeed()).toBeGreaterThan(100);
    host.reportShown?.(1);
    expect(host.getAnimationSpeed()).toBe(2);
    // A jump has no animation of its own.
    void replay.show(0, 2);
    expect(host.getAnimationSpeed()).toBeGreaterThan(100);
    host.reportShown?.(2);
    expect(host.getAnimationSpeed()).toBeGreaterThan(100);
    host.reportShown?.(0);
    expect(host.getAnimationSpeed()).toBe(2);
  });

  it('keeps a revision inside the recorded match', async () => {
    const { table, replay } = await openReplay(99);
    expect(table.lastUpdate()?.revision).toBe(3);
    await replay.show(-4, 1);
    expect(table.lastUpdate()?.revision).toBe(0);
  });

  it('shows the picture of the chosen player, or of the first one', async () => {
    const { table, replay } = await openReplay(1, 'player-2');
    expect(table.lastUpdate()).toMatchObject({ playerId: 'player-2', revision: 1 });
    replay.setViewer(SPECTATOR_ID);
    await settle();
    expect(table.lastUpdate()).toMatchObject({ playerId: SPECTATOR_ID, revision: 1 });
    replay.setViewer('nobody');
    await settle();
    expect(table.lastUpdate()?.playerId).toBe('player-1');
    expect(table.lastReport()?.viewer).toBe('player-1');
  });
});
