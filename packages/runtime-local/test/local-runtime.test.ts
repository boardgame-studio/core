import heartsAdapter from '@boardgame-studio/example-hearts/presentation';
import hearts from '@boardgame-studio/example-hearts/rules';
import adapter from '@boardgame-studio/example-tic-tac-toe/presentation';
import game, { type Command, type MarkPlaced } from '@boardgame-studio/example-tic-tac-toe/rules';
import { accept, randomAgent } from '@boardgame-studio/game-sdk';
import { findNode, listOfferedIntents } from '@boardgame-studio/presentation-contract';
import { describe, expect, it, vi } from 'vitest';
import { hostMessageSchema } from '@boardgame-studio/renderer-protocol';
import { LocalRuntime } from '../src/index.js';
import { FakeClock, FakeRenderer, settle } from './fakes.js';

const screen = { width: 1280, height: 720 };
const setup = { players: ['ana', 'boris'], seed: 'local' };
const names = { ana: 'Ana', boris: 'Boris', ceca: 'Ceca', dejan: 'Dejan' };

function prepare() {
  const renderer = new FakeRenderer();
  const clock = new FakeClock();
  const onError = vi.fn();
  const base = { game, adapter, renderer, clock, onError, screen, setup, names };
  return { renderer, clock, onError, base };
}

function prepareHearts() {
  const { base, ...rest } = prepare();
  const players = ['ana', 'boris', 'ceca', 'dejan'];
  const heartsSetup = { players, seed: 'local', options: { target: 50 } };
  return { ...rest, base: { ...base, game: hearts, adapter: heartsAdapter, setup: heartsSetup } };
}

/** Marks three cards and passes them. */
function passThree(renderer: FakeRenderer): void {
  const cards = listOfferedIntents(renderer.model).slice(0, 3);
  for (const { nodeId } of cards) renderer.select(nodeId);
  renderer.activate('pass');
}

describe('the tools for developers', () => {
  it('can take back commands', async () => {
    const { renderer, base } = prepare();
    const runtime = new LocalRuntime({ ...base, setup: { ...setup, allowUndo: true } });
    runtime.start();
    runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await settle();
    expect(runtime.nextViewer).toBe('boris');
    runtime.undo();
    await settle();
    expect(runtime.nextViewer).toBeNull();
    expect(renderer.textOf('status')).toBe('Your turn, Ana');
    expect(renderer.model.revision).toBe(2);
  });

  it('can pause computer players', async () => {
    const { clock, base } = prepare();
    const runtime = new LocalRuntime({ ...base, agents: { boris: randomAgent } });
    runtime.start();
    runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await settle();
    runtime.setPaused(true);
    await clock.advance(5000);
    await settle();
    expect(runtime.session.revision).toBe(1);
    runtime.setPaused(false);
    await clock.advance(5000);
    await settle();
    expect(runtime.session.revision).toBe(2);
  });
});

describe('a match of two people', () => {
  it('goes from intents to commands to pictures', async () => {
    const { renderer, base, onError } = prepare();
    const onChange = vi.fn();
    const runtime = new LocalRuntime({ ...base, hidesBetweenPlayers: false, onChange });
    runtime.start();
    for (const cell of [0, 3, 1, 4, 2]) {
      renderer.activate(`cell-${cell}`);
      await settle();
    }
    expect(runtime.session.result).toEqual({ winners: ['ana'] });
    expect(renderer.textOf('status')).toBe('Ana wins');
    expect(renderer.model.revision).toBe(5);
    expect(renderer.pictures.filter(({ effect }) => effect !== null)).toHaveLength(5);
    expect(onChange).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('shows the picture of the person whose turn it is', async () => {
    const { renderer, base } = prepare();
    const runtime = new LocalRuntime({ ...base, hidesBetweenPlayers: false });
    runtime.start();
    expect(runtime.viewer).toBe('ana');
    renderer.activate('cell-0');
    await settle();
    expect(runtime.viewer).toBe('boris');
    expect(renderer.textOf('status')).toBe('Your turn, Boris');
  });

  it('can keep the picture of one player', async () => {
    const { renderer, base } = prepare();
    const runtime = new LocalRuntime(base);
    runtime.setViewer('boris');
    runtime.start();
    expect(runtime.viewer).toBe('boris');
    expect(runtime.nextViewer).toBeNull();
    runtime.setViewer('ana');
    renderer.activate('cell-0');
    await settle();
    expect(runtime.viewer).toBe('ana');
    expect(renderer.textOf('status')).not.toContain('Your turn');
    runtime.setViewer(null);
    expect(runtime.viewer).toBe('boris');
    expect(() => {
      runtime.setViewer('ceca');
    }).toThrow('does not take part');
  });

  it('accepts a command as any player', async () => {
    const { renderer, base } = prepare();
    const runtime = new LocalRuntime({ ...base, hidesBetweenPlayers: false });
    expect(runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 })).toBeNull();
    runtime.start();
    expect(runtime.submit('boris', { type: 'PLACE_MARK', cell: 0 })).toMatchObject({ ok: false });
    expect(runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 })).toMatchObject({ ok: true });
    await settle();
    expect(renderer.textOf('status')).toBe('Your turn, Boris');
  });

  it('ignores an intent that the picture does not offer', async () => {
    const { renderer, base } = prepare();
    const runtime = new LocalRuntime({ ...base, hidesBetweenPlayers: false });
    runtime.start();
    renderer.activate('cell-0');
    await settle();
    renderer.activate('cell-0');
    renderer.activate('moon');
    expect(runtime.session.revision).toBe(1);
  });

  it('reports a refused command, and shows the picture again', () => {
    const { renderer, base, onError } = prepare();
    const onRefused = vi.fn();
    const command = { type: 'PLACE_MARK', cell: 99 } as unknown as Command;
    const broken = { ...adapter, mapIntent: () => ({ command }) };
    new LocalRuntime({ ...base, adapter: broken, hidesBetweenPlayers: false, onRefused }).start();
    const before = renderer.pictures.length;
    renderer.activate('cell-0');
    expect(onRefused).toHaveBeenCalledOnce();
    expect(renderer.pictures).toHaveLength(before + 1);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('updates for renderers', () => {
  it('tell each player what that player may know', async () => {
    const { base } = prepareHearts();
    const runtime = new LocalRuntime({ ...base, agents: { dejan: randomAgent } });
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
      deadline: null,
    });
    expect(ana.view).toEqual(runtime.session.getPlayerView('ana'));
    expect(ana.view).not.toEqual(dejan.view);
    expect(ana.actions.length).toBeGreaterThan(0);
    // A computer player does not need the commands of a person.
    expect(dejan.actions).toEqual([]);
  });

  it('carry the events of a change, as the player may see them', () => {
    const { base } = prepare();
    const runtime = new LocalRuntime(base);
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
  it('covers the screen until the next person is ready', async () => {
    const { renderer, base } = prepareHearts();
    const agents = { ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    expect(runtime.nextViewer).toBe('ana');
    expect(renderer.textOf('hand-over-text')).toBe('Pass the device to Ana');
    renderer.activate('hand-over-ready');
    expect(findNode(renderer.model, 'hand')).not.toBeNull();

    passThree(renderer);
    await settle();
    expect(runtime.nextViewer).toBe('boris');
    const covered = JSON.stringify(renderer.model);
    for (const hand of Object.values(runtime.session.state.hands)) {
      for (const card of hand) expect(covered).not.toContain(card);
    }
    renderer.activate('hand-over-ready');
    expect(runtime.viewer).toBe('boris');
    expect(runtime.nextViewer).toBeNull();
  });

  it('stays covered while computer players act', async () => {
    const { renderer, clock, base } = prepareHearts();
    const agents = { ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    await clock.advance(5000);
    expect(runtime.session.revision).toBe(2);
    for (const { model } of renderer.pictures) {
      expect(findNode(model, 'hand-over-text')).not.toBeNull();
    }
  });

  it('does not happen with one person', () => {
    const { renderer, base } = prepareHearts();
    const agents = { boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    expect(runtime.nextViewer).toBeNull();
    expect(findNode(renderer.model, 'hand')).not.toBeNull();
  });
});

describe('computer players', () => {
  it('wait a moment, and for the end of an animation', async () => {
    const { renderer, clock, base } = prepare();
    renderer.isSlow = true;
    const runtime = new LocalRuntime({ ...base, agents: { boris: randomAgent }, agentDelay: 500 });
    runtime.start();
    renderer.activate('cell-0');
    await clock.advance(10_000);
    expect(runtime.session.revision).toBe(1);
    renderer.finish();
    await clock.advance(499);
    expect(runtime.session.revision).toBe(1);
    await clock.advance(1);
    expect(runtime.session.revision).toBe(2);
    expect(runtime.viewer).toBe('ana');
  });

  it('keep the marks of a person who still chooses', async () => {
    const { renderer, clock, base } = prepareHearts();
    const agents = { boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    const [first] = listOfferedIntents(renderer.model);
    renderer.select(first?.nodeId ?? '');
    await clock.advance(5000);
    expect(runtime.session.activePlayers).toEqual(['ana']);
    expect(renderer.textOf('pass')).toBe('Pass 1 of 3');
  });

  it('can play a whole match', async () => {
    const { renderer, clock, base, onError } = prepareHearts();
    const agents = { ana: randomAgent, boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    await clock.advance(1_000_000);
    expect(onError).not.toHaveBeenCalled();
    expect(runtime.session.status).toBe('finished');
    expect(clock.jobs).toBe(0);
    expect(listOfferedIntents(renderer.model)).toEqual([]);
  });

  it('are asked again when somebody acts in between', async () => {
    const { renderer, clock, base, onError } = prepareHearts();
    let answer: (() => void) | null = null;
    const views: unknown[] = [];
    const slow: typeof randomAgent = {
      chooseCommand(choice) {
        views.push(choice.view);
        const command = randomAgent.chooseCommand(choice);
        if (views.length > 1) return command;
        return new Promise((resolve) => {
          answer = () => {
            resolve(command);
          };
        }) as never;
      },
    };
    const agents = { boris: slow, ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    await clock.advance(1000);
    expect(views).toHaveLength(1);
    passThree(renderer);
    await settle();
    (answer as (() => void) | null)?.();
    await clock.advance(600);
    expect(views).toHaveLength(2);
    expect(runtime.session.revision).toBe(2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('need a seat', () => {
    const { base } = prepare();
    expect(() => new LocalRuntime({ ...base, agents: { zoran: randomAgent } })).toThrow(
      /no seat "zoran"/,
    );
  });

  it('stop the match with an illegal command', async () => {
    const { clock, base, onError } = prepare();
    const illegal = { chooseCommand: (): Command => ({ type: 'PLACE_MARK', cell: 99 }) };
    const runtime = new LocalRuntime({ ...base, agents: { ana: illegal } });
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
    const runtime = new LocalRuntime({ ...base, game: timed, hidesBetweenPlayers: false });
    runtime.start();
    expect(runtime.deadline).toBe(10_000);
    await clock.advance(4000);
    renderer.activate('cell-5');
    expect(runtime.deadline).toBe(14_000);
    await clock.advance(10_000);
    expect(runtime.session.history.map(({ kind }) => kind)).toEqual(['command', 'timeout']);
    expect(findNode(renderer.model, 'mark-0')).not.toBeNull();
  });
});

describe('the runtime', () => {
  it('uses the new size of the screen', () => {
    const { renderer, base } = prepareHearts();
    const agents = { boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const runtime = new LocalRuntime({ ...base, agents });
    runtime.start();
    expect(findNode(renderer.model, 'hand-1')).toBeNull();
    runtime.resize({ width: 390, height: 844 });
    expect(renderer.sizes).toEqual([{ width: 390, height: 844 }]);
    expect(findNode(renderer.model, 'hand-1')).not.toBeNull();
  });

  it('leaves nothing behind when it stops', async () => {
    const { renderer, clock, base } = prepare();
    const runtime = new LocalRuntime({ ...base, agents: { ana: randomAgent } });
    runtime.start();
    expect(clock.jobs).toBe(1);
    runtime.stop();
    expect(clock.jobs).toBe(0);
    expect(renderer.listener).toBeNull();
    await clock.advance(10_000);
    expect(runtime.session.revision).toBe(0);
    expect(() => {
      runtime.start();
    }).toThrow(/only once/);
  });

  it('stops and reports a bug in the adapter', () => {
    const { renderer, base, onError } = prepare();
    const broken = {
      ...adapter,
      mapIntent: () => {
        throw new Error('bug');
      },
    };
    const runtime = new LocalRuntime({ ...base, adapter: broken, hidesBetweenPlayers: false });
    runtime.start();
    renderer.activate('cell-0');
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('bug'));
    expect(renderer.listener).toBeNull();
  });
});
