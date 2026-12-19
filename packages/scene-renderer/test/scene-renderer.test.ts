import heartsAdapter from '@boardgame-studio/example-hearts/presentation';
import hearts from '@boardgame-studio/example-hearts/rules';
import adapter from '@boardgame-studio/example-tic-tac-toe/presentation';
import game, { type Command } from '@boardgame-studio/example-tic-tac-toe/rules';
import { randomAgent, type PlayerAgent } from '@boardgame-studio/game-sdk';
import { findNode, listOfferedIntents } from '@boardgame-studio/presentation-contract';
import { RENDERER_PROTOCOL_VERSION } from '@boardgame-studio/renderer-protocol';
import { startBrowserMatch } from '@boardgame-studio/runtime-local';
import { describe, expect, it, vi } from 'vitest';
import { createSceneRenderer } from '../src/index.js';
import { createHost, FakeClock, FakeDrawer, settle } from './fakes.js';

const names = { ana: 'Ana', boris: 'Boris', ceca: 'Ceca', dejan: 'Dejan' };

/** Starts tic-tac-toe, or another game, with a scene renderer that draws into a fake. */
async function play(
  options: {
    readonly adapter?: typeof adapter | typeof heartsAdapter;
    readonly hearts?: boolean;
    readonly agents?: Readonly<Record<string, PlayerAgent<unknown, Command>>>;
    readonly onRefused?: () => void;
  } = {},
) {
  const drawer = new FakeDrawer();
  const clock = new FakeClock();
  const onError = vi.fn();
  const { host, observeSize, resize } = createHost();
  const renderer = createSceneRenderer((options.adapter ?? adapter) as typeof adapter, {
    createDrawer: () => drawer,
    observeSize,
  });
  const setup = options.hearts
    ? { players: ['ana', 'boris', 'ceca', 'dejan'], seed: 'scene', options: { target: 50 } }
    : { players: ['ana', 'boris'], seed: 'scene' };
  const match = await startBrowserMatch(
    {
      game: (options.hearts ? hearts : game) as typeof game,
      setup,
      names,
      clock,
      hidesBetweenPlayers: false,
      onError,
      ...(options.agents && { agents: options.agents }),
      ...(options.onRefused && { onRefused: options.onRefused }),
    },
    renderer,
    host,
  );
  await settle();
  return { drawer, clock, onError, resize, match, runtime: match.runtime };
}

describe('a scene renderer', () => {
  it('speaks the current protocol', () => {
    expect(createSceneRenderer(adapter).protocol).toBe(RENDERER_PROTOCOL_VERSION);
  });

  it('turns intents into commands, and updates into pictures', async () => {
    const { drawer, runtime, onError } = await play();
    for (const cell of [0, 3, 1, 4, 2]) {
      drawer.activate(`cell-${cell}`);
      await settle();
    }
    expect(runtime.session.result).toEqual({ winners: ['ana'] });
    expect(drawer.textOf('status')).toBe('Ana wins');
    expect(drawer.model.revision).toBe(5);
    expect(drawer.pictures.filter(({ effect }) => effect !== null)).toHaveLength(5);
    expect(onError).not.toHaveBeenCalled();
  });

  it('ignores an intent that the picture does not offer', async () => {
    const { drawer, runtime } = await play();
    drawer.activate('cell-0');
    await settle();
    drawer.activate('cell-0');
    drawer.activate('moon');
    await settle();
    expect(runtime.session.revision).toBe(1);
  });

  it('draws again after a refused command', async () => {
    const onRefused = vi.fn();
    const command = { type: 'PLACE_MARK', cell: 99 } as unknown as Command;
    const broken = { ...adapter, mapIntent: () => ({ command }) };
    const { drawer, onError } = await play({ adapter: broken, onRefused });
    const before = drawer.pictures.length;
    drawer.activate('cell-0');
    await settle();
    expect(onRefused).toHaveBeenCalledOnce();
    expect(drawer.pictures).toHaveLength(before + 1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps the marks of a person who still chooses', async () => {
    const agents = { boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const { drawer, clock, runtime } = await play({ adapter: heartsAdapter, hearts: true, agents });
    const [first] = listOfferedIntents(drawer.model);
    drawer.select(first?.nodeId ?? '');
    await clock.advance(5000);
    expect(runtime.session.activePlayers).toEqual(['ana']);
    expect(drawer.textOf('pass')).toBe('Pass 1 of 3');
    // The first card stays marked, so two more are enough.
    for (const { nodeId } of listOfferedIntents(drawer.model).slice(1, 3)) drawer.select(nodeId);
    drawer.activate('pass');
    await clock.advance(5000);
    expect(runtime.session.revision).toBeGreaterThan(3);
  });

  it('forgets the choice of another player', async () => {
    const { drawer, runtime } = await play({ adapter: heartsAdapter, hearts: true });
    const [first] = listOfferedIntents(drawer.model);
    drawer.select(first?.nodeId ?? '');
    expect(drawer.textOf('pass')).toBe('Pass 1 of 3');
    runtime.setViewer('boris');
    await settle();
    expect(drawer.textOf('pass')).toBe('Pass 0 of 3');
  });

  it('uses the new size of the screen', async () => {
    const agents = { boris: randomAgent, ceca: randomAgent, dejan: randomAgent };
    const { drawer, resize } = await play({ adapter: heartsAdapter, hearts: true, agents });
    expect(findNode(drawer.model, 'hand-1')).toBeNull();
    resize(390, 844);
    expect(drawer.sizes).toEqual([{ width: 390, height: 844 }]);
    expect(findNode(drawer.model, 'hand-1')).not.toBeNull();
  });

  it('reports a change as shown when its animation ends', async () => {
    const { drawer, clock, runtime } = await play({ agents: { boris: randomAgent } });
    drawer.isSlow = true;
    drawer.activate('cell-0');
    await clock.advance(5000);
    expect(runtime.session.revision).toBe(1);
    drawer.finish();
    await clock.advance(600);
    expect(runtime.session.revision).toBe(2);
  });

  it('stops the match after a bug in the adapter', async () => {
    const broken = {
      ...adapter,
      mapIntent: () => {
        throw new Error('bug');
      },
    };
    const { drawer, onError, runtime } = await play({ adapter: broken });
    drawer.activate('cell-0');
    expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('bug'));
    expect(runtime.submit('ana', { type: 'PLACE_MARK', cell: 0 })).toBeNull();
  });

  it('leaves nothing behind when it stops', async () => {
    const { drawer, match } = await play();
    await match.stop();
    expect(drawer.listener).toBeNull();
  });
});
