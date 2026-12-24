import swap from '@boardgame-studio/core-test-games/swap';
import game, { type Command, type MarkPlaced } from '@boardgame-studio/core-test-games/marks';
import { accept, randomBot, SPECTATOR_ID } from '@boardgame-studio/sdk';
import { hostMessageSchema, type RendererMessage } from '@boardgame-studio/renderer-protocol';
import { describe, expect, it, vi } from 'vitest';
import { LocalRuntime } from '../src/index.js';
import { FakeClock, FakeRenderer, settle } from './fakes.js';

const setup = { players: ['ana', 'boris'], seed: 'local' };
const names = { ana: 'Ana', boris: 'Boris', ceca: 'Ceca', dejan: 'Dejan' };

function prepare() {
  const renderer = new FakeRenderer();
  const clock = new FakeClock();
  const onError = vi.fn();
  const base = { game, send: renderer.send, clock, onError, setup, names };
  return { renderer, clock, onError, base };
}

function prepareSwap() {
  const { base, ...rest } = prepare();
  const players = ['ana', 'boris', 'ceca', 'dejan'];
  const swapSetup = { players, seed: 'local' };
  return { ...rest, base: { ...base, game: swap, setup: swapSetup } };
}

/** Lets the renderer answer the runtime. */
function connect<Runtime extends { receive(message: RendererMessage<never>): void }>(
  renderer: FakeRenderer,
  runtime: Runtime,
): Runtime {
  renderer.connect((message) => {
    runtime.receive(message as RendererMessage<never>);
  });
  return runtime;
}

/** Passes the first card that the player on the screen can pass. */
function passOne(renderer: FakeRenderer): void {
  renderer.play(renderer.update.actions[0]);
}

describe('the tools for developers', () => {
  it('can take back commands', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, setup: { ...setup, allowUndo: true } }),
    );
    runtime.start();
    runtime.takeDevice();
    runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await settle();
    expect(runtime.nextViewer).toBe('boris');
    runtime.undo();
    await settle();
    expect(runtime.nextViewer).toBeNull();
    expect(renderer.update).toMatchObject({ playerId: 'ana', activePlayers: ['ana'] });
    expect(renderer.update.revision).toBe(2);
  });

  it('can pause computer players', async () => {
    const { renderer, clock, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots: { boris: randomBot } }));
    runtime.start();
    runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await settle();
    runtime.setPaused(true);
    await clock.advance(5000);
    await settle();
    expect(runtime.session.revision).toBe(1);
    runtime.setPaused(false);
    await clock.advance(5000);
    expect(runtime.session.revision).toBe(2);
  });
});

describe('a match of two people', () => {
  it('goes from commands to updates', async () => {
    const { renderer, base, onError } = prepare();
    const onChange = vi.fn();
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, hidesBetweenPlayers: false, onChange }),
    );
    runtime.start();
    for (const cell of [0, 3, 1, 4, 2]) {
      renderer.play({ type: 'PLACE_MARK', cell });
      await settle();
    }
    expect(runtime.session.result).toEqual({ winners: ['ana'] });
    expect(renderer.update).toMatchObject({ revision: 5, result: { winners: ['ana'] } });
    expect(renderer.updates.filter(({ events }) => events.length > 0)).toHaveLength(5);
    expect(onChange).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('shows the renderer of the person whose turn it is', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    runtime.start();
    expect(runtime.viewer).toBe('ana');
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    await settle();
    expect(runtime.viewer).toBe('boris');
    expect(renderer.update).toMatchObject({ playerId: 'boris', activePlayers: ['boris'] });
    expect(renderer.update.actions).toHaveLength(8);
  });

  it('can keep the renderer of one player', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime(base));
    runtime.setViewer('boris');
    runtime.start();
    expect(runtime.viewer).toBe('boris');
    expect(runtime.nextViewer).toBeNull();
    runtime.setViewer('ana');
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    await settle();
    expect(runtime.viewer).toBe('ana');
    expect(renderer.update).toMatchObject({ playerId: 'ana', actions: [] });
    runtime.setViewer(null);
    expect(runtime.viewer).toBe('boris');
    expect(() => {
      runtime.setViewer('ceca');
    }).toThrow('does not take part');
  });

  it('can show what a spectator sees, who cannot play', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    runtime.setViewer(SPECTATOR_ID);
    runtime.start();
    await settle();
    expect(renderer.update).toMatchObject({ playerId: SPECTATOR_ID, actions: [] });
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    await settle();
    expect(runtime.session.revision).toBe(0);
    expect(renderer.refusals).toMatchObject([{ refusal: { code: 'NOT_ACTIVE' } }]);
  });

  it('accepts a command as any player', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    expect(runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 })).toBeNull();
    runtime.start();
    expect(runtime.submit('boris', { type: 'PLACE_MARK', cell: 0 })).toMatchObject({ ok: false });
    expect(runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 })).toMatchObject({ ok: true });
    await settle();
    expect(renderer.update.playerId).toBe('boris');
  });

  it('names the command of the player in the update and in a refusal', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    runtime.start();
    const placed = renderer.play({ type: 'PLACE_MARK', cell: 4 });
    await settle();
    // The screen moves to Boris, whose update names no command of his.
    expect(
      renderer.updates.find((update) => update.revision === 1 && update.playerId === 'ana'),
    ).toMatchObject({ commandId: placed });
    expect(renderer.update).toMatchObject({ playerId: 'boris', commandId: null });
    const taken = renderer.play({ type: 'PLACE_MARK', cell: 4 });
    expect(renderer.refusals.at(-1)).toMatchObject({ commandId: taken });
  });

  it('answers a command that arrives again once, and sends the picture again', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    runtime.setViewer('ana');
    runtime.start();
    const command = { type: 'PLACE_MARK', cell: 0 } as const;
    runtime.receive({ type: 'command', revision: 0, commandId: 'again', command });
    await settle();
    const sent = renderer.updates.length;
    runtime.receive({ type: 'command', revision: 0, commandId: 'again', command });
    await settle();
    expect(runtime.session.revision).toBe(1);
    expect(renderer.refusals).toEqual([]);
    expect(renderer.updates).toHaveLength(sent + 1);
    expect(renderer.update).toMatchObject({ revision: 1, events: [] });
  });

  it('refuses a command for an older revision', async () => {
    const { renderer, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false }));
    runtime.start();
    runtime.receive({
      type: 'command',
      revision: 0,
      commandId: 'c1',
      command: { type: 'PLACE_MARK', cell: 0 },
    });
    await settle();
    runtime.receive({
      type: 'command',
      revision: 0,
      commandId: 'c2',
      command: { type: 'PLACE_MARK', cell: 1 },
    });
    expect(runtime.session.revision).toBe(1);
    expect(renderer.refusals).toHaveLength(1);
    expect(renderer.refusals[0]).toMatchObject({
      type: 'refused',
      command: { type: 'PLACE_MARK', cell: 1 },
      refusal: { source: 'engine', code: 'STALE_REVISION' },
    });
  });

  it('answers a refused command to the renderer, and sends no new update', () => {
    const { renderer, base, onError } = prepare();
    const onRefused = vi.fn();
    connect(renderer, new LocalRuntime({ ...base, hidesBetweenPlayers: false, onRefused })).start();
    const before = renderer.updates.length;
    const command = { type: 'PLACE_MARK', cell: 99 } as unknown as Command;
    renderer.play(command);
    expect(onRefused).toHaveBeenCalledOnce();
    expect(renderer.refusals).toHaveLength(1);
    expect(renderer.refusals[0]?.command).toEqual(command);
    expect(renderer.updates).toHaveLength(before);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('updates', () => {
  it('tell each player what that player may know', async () => {
    const { base, renderer } = prepareSwap();
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots: { dejan: randomBot } }));
    runtime.start();
    await settle();
    const ana = runtime.createUpdate('ana');
    const dejan = runtime.createUpdate('dejan');
    expect(hostMessageSchema.parse(ana)).toEqual(ana);
    expect(ana).toMatchObject({
      type: 'update',
      playerId: 'ana',
      revision: 0,
      events: [],
      result: null,
      names: { ana: 'Ana', dejan: 'Dejan' },
      remainingMs: null,
      commandId: null,
    });
    expect(ana.view).toEqual(runtime.session.getPlayerView('ana'));
    expect(ana.view).not.toEqual(dejan.view);
    expect(ana.actions.length).toBeGreaterThan(0);
    // A computer player does not need the commands of a person.
    expect(dejan.actions).toEqual([]);
  });

  it('carry the colors of the pieces', () => {
    const { base, renderer } = prepare();
    const colors = { ana: { id: 'red', name: 'Red', value: '#e53935' } };
    const runtime = connect(renderer, new LocalRuntime({ ...base, colors }));
    runtime.start();
    expect(runtime.createUpdate('ana').colors).toEqual(colors);
  });

  it('carry the events of a change, as the player may see them', () => {
    const { base, renderer } = prepare();
    const runtime = connect(renderer, new LocalRuntime(base));
    runtime.start();
    const submitted = runtime.submit('ana', { type: 'PLACE_MARK', cell: 4 });
    if (!submitted?.ok) throw new Error('The move was refused.');
    const update = runtime.createUpdate('boris', submitted.events);
    expect(update.revision).toBe(1);
    expect(update.events).toEqual(runtime.session.getPlayerEvents(submitted.events, 'boris'));
    expect(update.events).not.toEqual([]);
    expect(update.activePlayers).toEqual(['boris']);
  });
});

describe('handing over the device', () => {
  it('sends nothing until the next person is ready', async () => {
    const { renderer, base } = prepareSwap();
    const bots = { ceca: randomBot, dejan: randomBot };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots }));
    runtime.start();
    expect(runtime.nextViewer).toBe('ana');
    expect(renderer.updates).toEqual([]);
    runtime.takeDevice();
    expect(renderer.update.playerId).toBe('ana');

    passOne(renderer);
    await settle();
    expect(runtime.nextViewer).toBe('boris');
    const count = renderer.updates.length;
    // Behind the cover, nobody may play.
    renderer.play(runtime.session.getAvailableActions('boris')[0]);
    expect(renderer.updates).toHaveLength(count);
    expect(renderer.updates.every(({ playerId }) => playerId === 'ana')).toBe(true);
    runtime.takeDevice();
    expect(runtime.viewer).toBe('boris');
    expect(runtime.nextViewer).toBeNull();
    expect(renderer.update.playerId).toBe('boris');
  });

  it('stays covered while computer players act', async () => {
    const { renderer, clock, base } = prepareSwap();
    const bots = { ceca: randomBot, dejan: randomBot };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots }));
    runtime.start();
    await clock.advance(5000);
    expect(runtime.session.revision).toBe(2);
    expect(renderer.updates).toEqual([]);
  });

  it('does not happen with one person', () => {
    const { renderer, base } = prepareSwap();
    const bots = { boris: randomBot, ceca: randomBot, dejan: randomBot };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots }));
    runtime.start();
    expect(runtime.nextViewer).toBeNull();
    expect(renderer.update.playerId).toBe('ana');
  });
});

describe('computer players', () => {
  it('wait a moment, and for the renderer to show the change', async () => {
    const { renderer, clock, base } = prepare();
    renderer.isSlow = true;
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, bots: { boris: randomBot }, botDelay: 500 }),
    );
    runtime.start();
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    await clock.advance(5000);
    expect(runtime.session.revision).toBe(1);
    renderer.finish();
    await clock.advance(499);
    expect(runtime.session.revision).toBe(1);
    await clock.advance(1);
    expect(runtime.session.revision).toBe(2);
    expect(runtime.viewer).toBe('ana');
  });

  it('do not wait for ever for a renderer that never reports', async () => {
    const { renderer, clock, base } = prepare();
    renderer.isSlow = true;
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, bots: { boris: randomBot }, shownTimeout: 3000 }),
    );
    runtime.start();
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    await clock.advance(3599);
    expect(runtime.session.revision).toBe(1);
    await clock.advance(1);
    expect(runtime.session.revision).toBe(2);
  });

  it('can play a whole match', async () => {
    const { renderer, clock, base, onError } = prepareSwap();
    const bots = { ana: randomBot, boris: randomBot, ceca: randomBot, dejan: randomBot };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots }));
    runtime.start();
    await clock.advance(1_000_000);
    expect(onError).not.toHaveBeenCalled();
    expect(runtime.session.status).toBe('finished');
    expect(clock.jobs).toBe(0);
    expect(renderer.update.actions).toEqual([]);
    expect(renderer.update.result).not.toBeNull();
  });

  it('are asked again when somebody acts in between', async () => {
    const { renderer, clock, base, onError } = prepareSwap();
    let answer: (() => void) | null = null;
    const views: unknown[] = [];
    const slow: typeof randomBot = {
      chooseCommand(choice) {
        views.push(choice.view);
        const command = randomBot.chooseCommand(choice);
        if (views.length > 1) return command;
        return new Promise((resolve) => {
          answer = () => {
            resolve(command);
          };
        }) as never;
      },
    };
    const bots = { boris: slow, ceca: randomBot, dejan: randomBot };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots }));
    runtime.start();
    runtime.takeDevice();
    await clock.advance(1000);
    expect(views).toHaveLength(1);
    passOne(renderer);
    await settle();
    (answer as (() => void) | null)?.();
    await clock.advance(600);
    expect(views).toHaveLength(2);
    expect(runtime.session.revision).toBe(2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('need a seat', () => {
    const { base } = prepare();
    expect(() => new LocalRuntime({ ...base, bots: { zoran: randomBot } })).toThrow(
      /no seat "zoran"/,
    );
  });

  it('stop the match with an illegal command', async () => {
    const { renderer, clock, base, onError } = prepare();
    const illegal = { chooseCommand: (): Command => ({ type: 'PLACE_MARK', cell: 99 }) };
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots: { ana: illegal } }));
    runtime.start();
    await clock.advance(10_000);
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'COMMAND_REFUSED' }),
    );
  });
});

describe('the time limit', () => {
  it('runs on the clock of the runtime', async () => {
    const { renderer, clock, base } = prepare();
    const timed = {
      ...game,
      timer: {
        getTimeLimit: ({ board }: { readonly board: readonly unknown[] }) => ({
          id: `turn-${board.filter((owner) => owner !== null).length}`,
          seconds: 10,
        }),
        onTimeout: (state: Parameters<typeof game.getActivePlayers>[0]) => {
          const cell = state.board.indexOf(null);
          const [playerId = ''] = game.getActivePlayers(state);
          return accept<typeof state, MarkPlaced>({
            ...state,
            board: state.board.with(cell, playerId),
          });
        },
      },
    };
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, game: timed, hidesBetweenPlayers: false }),
    );
    runtime.start();
    expect(runtime.deadline).toBe(10_000);
    expect(renderer.update.remainingMs).toBe(10_000);
    await clock.advance(4000);
    renderer.play({ type: 'PLACE_MARK', cell: 5 });
    expect(runtime.deadline).toBe(14_000);
    // The time is a duration, so the clocks of host and device need not agree.
    expect(renderer.update.remainingMs).toBe(10_000);
    await clock.advance(10_000);
    expect(runtime.session.history.map(({ kind }) => kind)).toEqual(['command', 'timeout']);
    expect(renderer.update.revision).toBe(2);
  });
});

describe('the runtime', () => {
  it('leaves nothing behind when it stops', async () => {
    const { renderer, clock, base } = prepare();
    const runtime = connect(renderer, new LocalRuntime({ ...base, bots: { ana: randomBot } }));
    runtime.start();
    expect(clock.jobs).toBeGreaterThan(0);
    runtime.stop();
    expect(clock.jobs).toBe(0);
    await clock.advance(10_000);
    expect(runtime.session.revision).toBe(0);
    renderer.play({ type: 'PLACE_MARK', cell: 0 });
    expect(runtime.session.revision).toBe(0);
    expect(() => {
      runtime.start();
    }).toThrow(/only once/);
  });

  it('stops and reports a bug in the game', () => {
    const { renderer, base, onError } = prepare();
    const broken = {
      ...game,
      getAvailableActions: () => {
        throw new Error('bug');
      },
    };
    const runtime = connect(
      renderer,
      new LocalRuntime({ ...base, game: broken, hidesBetweenPlayers: false }),
    );
    runtime.start();
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ code: 'GAME_CODE_FAILED', cause: new Error('bug') }),
    );
    runtime.receive({
      type: 'command',
      revision: 0,
      commandId: 'c3',
      command: { type: 'PLACE_MARK', cell: 0 },
    });
    expect(runtime.session.revision).toBe(0);
  });
});
