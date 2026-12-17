import {
  scheduleEffects,
  type PresentationEffect,
  type ScheduledEffect,
} from '@boardgame-studio/presentation-contract';
import type { Pose } from '../scene/lift-layer.js';

/** Starts and ends slowly. `progress` is between 0 and 1. */
export function ease(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
}

/** Returns how much of an effect is over, between 0 and 1. */
export function getProgress({ start, end }: ScheduledEffect, time: number): number {
  return end <= start
    ? Number(time >= start)
    : Math.min(Math.max((time - start) / (end - start), 0), 1);
}

export function mixPoses(from: Pose, to: Pose, progress: number): Pose {
  const mix = (a: number, b: number) => a + (b - a) * progress;
  // A card never turns the long way around.
  const turn = Math.atan2(
    Math.sin(to.rotation - from.rotation),
    Math.cos(to.rotation - from.rotation),
  );
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    scaleX: mix(from.scaleX, to.scaleX),
    scaleY: mix(from.scaleY, to.scaleY),
    rotation: from.rotation + turn * progress,
    opacity: mix(from.opacity, to.opacity),
  };
}

/**
 * Plans an animation. With reduced motion, everything that moves is there at once, and only
 * highlights take time.
 */
export function planEffects(
  effect: PresentationEffect,
  hasReducedMotion: boolean,
): ReturnType<typeof scheduleEffects> {
  return scheduleEffects(hasReducedMotion ? withoutMotion(effect) : effect);
}

function withoutMotion(effect: PresentationEffect): PresentationEffect {
  switch (effect.kind) {
    case 'sequence':
    case 'parallel':
      return { ...effect, effects: effect.effects.map(withoutMotion) };
    case 'highlight':
      return effect;
    default:
      return { ...effect, duration: 0 };
  }
}
