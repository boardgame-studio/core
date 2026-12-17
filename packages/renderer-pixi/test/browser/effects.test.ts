import type { PresentationEffect } from '@boardgame-studio/presentation-contract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { PixiRendererOptions } from '../../src/index.js';
import { fixtures, getFixture, mountRenderer } from './stage.js';

const stage = page.getByTestId('stage');

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

async function mount(name: string, options: PixiRendererOptions = {}) {
  const fixture = getFixture(name);
  if (!fixture.previous) throw new Error(`"${name}" has no previous model.`);
  const { renderer } = await mountRenderer(fixture.screen, { reducedMotion: false, ...options });
  await renderer.render(fixture.previous);
  vi.advanceTimersByTime(50);
  return { renderer, fixture };
}

/** Returns a function that says whether the promise is settled. */
function watch(promise: Promise<void>): () => Promise<boolean> {
  let isDone = false;
  void promise.then(() => (isDone = true));
  return async () => {
    await Promise.resolve();
    await Promise.resolve();
    return isDone;
  };
}

describe('an animation', () => {
  it('shows every moment of the effects', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    const isDone = watch(renderer.render(fixture.model, fixture.effect));
    // The piece is on its way, and everything else waits.
    vi.advanceTimersByTime(200);
    await expect.element(stage).toMatchScreenshot('effects-move');
    // A card comes from the deck, another one goes to the hand, and a square fades.
    vi.advanceTimersByTime(350);
    await expect.element(stage).toMatchScreenshot('effects-parallel');
    // The card turns, and still shows its back.
    vi.advanceTimersByTime(350);
    await expect.element(stage).toMatchScreenshot('effects-flip');
    vi.advanceTimersByTime(450);
    await expect.element(stage).toMatchScreenshot('effects-highlight');
    expect(await isDone()).toBe(false);
    vi.advanceTimersByTime(300);
    expect(await isDone()).toBe(true);
    await expect.element(stage).toMatchScreenshot('all-nodes');
  });

  it.each(Object.keys(fixtures))('of %s ends with the correct picture', async (name) => {
    const { previous, model, effect, screen } = getFixture(name);
    if (!previous || !effect) return;
    const { renderer } = await mountRenderer(screen, { reducedMotion: false });
    await renderer.render(previous);
    const isDone = watch(renderer.render(model, effect));
    vi.advanceTimersByTime(100);
    expect(await isDone()).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(await isDone()).toBe(true);
    await expect.element(stage).toMatchScreenshot(name);
  });

  it('moves a card from the hand to the table', async () => {
    const { renderer, fixture } = await mount('hearts-trick');
    void renderer.render(fixture.model, fixture.effect);
    vi.advanceTimersByTime(150);
    await expect.element(stage).toMatchScreenshot('effects-card');
  });
});

describe('a newer model', () => {
  it('ends the animation with the correct picture', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    const isDone = watch(renderer.render(fixture.model, fixture.effect));
    vi.advanceTimersByTime(500);
    const newest = watch(renderer.render({ ...fixture.model, revision: 3 }));
    expect(await isDone()).toBe(true);
    expect(await newest()).toBe(true);
    vi.advanceTimersByTime(50);
    await expect.element(stage).toMatchScreenshot('all-nodes');
  });

  it('can start its own animation', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    void renderer.render(fixture.model, fixture.effect);
    vi.advanceTimersByTime(500);
    const back: PresentationEffect = {
      kind: 'parallel',
      effects: [
        { kind: 'move', nodeId: 'piece' },
        { kind: 'fade', nodeId: 'drawn' },
        { kind: 'flip', nodeId: 'flipped' },
      ],
    };
    const isDone = watch(renderer.render(fixture.previous ?? fixture.model, back));
    vi.advanceTimersByTime(400);
    expect(await isDone()).toBe(true);
    await renderer.render(fixture.model);
    vi.advanceTimersByTime(50);
    await expect.element(stage).toMatchScreenshot('all-nodes');
  });
});

describe('the player', () => {
  it('can skip an animation, or make it faster', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    const skipped = watch(renderer.render(fixture.model, fixture.effect));
    vi.advanceTimersByTime(500);
    renderer.skipEffects();
    expect(await skipped()).toBe(true);
    await expect.element(stage).toMatchScreenshot('all-nodes');

    await renderer.render(fixture.previous ?? fixture.model);
    const fast = watch(renderer.render(fixture.model, fixture.effect));
    renderer.setAnimationSpeed(4);
    vi.advanceTimersByTime(300);
    expect(await fast()).toBe(false);
    vi.advanceTimersByTime(150);
    expect(await fast()).toBe(true);
  });

  it('can prefer reduced motion', async () => {
    const { renderer, fixture } = await mount('all-nodes', { reducedMotion: true });
    const isDone = watch(renderer.render(fixture.model, fixture.effect));
    vi.advanceTimersByTime(20);
    // Only the highlight takes time.
    await expect.element(stage).toMatchScreenshot('effects-reduced');
    vi.advanceTimersByTime(500);
    expect(await isDone()).toBe(true);
  });

  it('can leave during an animation', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    const isDone = watch(renderer.render(fixture.model, fixture.effect));
    vi.advanceTimersByTime(500);
    await renderer.destroy();
    expect(await isDone()).toBe(true);
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
  });

  it('does not wait in a hidden page', async () => {
    const { renderer, fixture } = await mount('all-nodes');
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(await watch(renderer.render(fixture.model, fixture.effect))()).toBe(true);
    vi.restoreAllMocks();
    // The player can also leave the page during an animation.
    await renderer.render(fixture.previous ?? fixture.model);
    const isDone = watch(renderer.render(fixture.model, fixture.effect));
    expect(await isDone()).toBe(false);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await isDone()).toBe(true);
    vi.restoreAllMocks();
  });
});
