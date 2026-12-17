import { walkNodes, type GamePresentationModel } from './model.js';
import type { Color } from './nodes.js';

/** In milliseconds. */
export const DEFAULT_EFFECT_DURATION = 300;

interface NodeEffect {
  /** A node of the new model, or of the previous one if it is gone. */
  readonly nodeId: string;
  /** In milliseconds. The default is `DEFAULT_EFFECT_DURATION`. */
  readonly duration?: number;
}

/**
 * An animation on the way from the previous model to the new one.
 *
 * Every effect ends with the picture of the new model. A renderer can therefore skip effects at any
 * time, and players who prefer reduced motion miss no information.
 */
export type PresentationEffect =
  /**
   * Moves a node to its place in the new model.
   *
   * It starts at the previous place of the node. `from` and `to` name another node to start or to
   * end at, for example a new card that comes from the deck. They can be nodes of either model, in
   * the world or on the screen. A node that is gone needs `to`, and disappears when it arrives.
   */
  | (NodeEffect & { readonly kind: 'move'; readonly from?: string; readonly to?: string })
  /** Lets a new node appear slowly, or a node that is gone disappear slowly. */
  | (NodeEffect & { readonly kind: 'fade' })
  /** Turns a card from its previous side to its new side. */
  | (NodeEffect & { readonly kind: 'flip' })
  /** Draws attention to a node for a moment. */
  | (NodeEffect & { readonly kind: 'highlight'; readonly color?: Color })
  | { readonly kind: 'wait'; readonly duration: number }
  /** Plays effects one after another. */
  | { readonly kind: 'sequence'; readonly effects: readonly PresentationEffect[] }
  /** Plays effects at the same time, and ends with the longest. */
  | { readonly kind: 'parallel'; readonly effects: readonly PresentationEffect[] };

export function sequence(...effects: readonly PresentationEffect[]): PresentationEffect {
  return { kind: 'sequence', effects };
}

export function parallel(...effects: readonly PresentationEffect[]): PresentationEffect {
  return { kind: 'parallel', effects };
}

/** Plays effects one after another, but starts each one before the previous one ends. */
export function stagger(delay: number, effects: readonly PresentationEffect[]): PresentationEffect {
  return parallel(
    ...effects.map((effect, index) =>
      index === 0 ? effect : sequence({ kind: 'wait', duration: index * delay }, effect),
    ),
  );
}

export interface ScheduledEffect {
  readonly effect: Exclude<PresentationEffect, { kind: 'wait' | 'sequence' | 'parallel' }>;
  /** In milliseconds after the start of the whole animation. */
  readonly start: number;
  readonly end: number;
}

/** Calculates when each effect starts and ends. */
export function scheduleEffects(effect: PresentationEffect): {
  readonly effects: readonly ScheduledEffect[];
  readonly duration: number;
} {
  const effects: ScheduledEffect[] = [];
  /** Returns the end of the effect. */
  const add = (current: PresentationEffect, start: number): number => {
    switch (current.kind) {
      case 'wait':
        return start + current.duration;
      case 'sequence':
        return current.effects.reduce((time, next) => add(next, time), start);
      case 'parallel':
        return Math.max(start, ...current.effects.map((next) => add(next, start)));
      default: {
        const end = start + (current.duration ?? DEFAULT_EFFECT_DURATION);
        effects.push({ effect: current, start, end });
        return end;
      }
    }
  };
  const duration = add(effect, 0);
  return { effects, duration };
}

/** Returns one message for each effect that the two models do not support. */
export function findEffectProblems(
  effect: PresentationEffect,
  previous: GamePresentationModel,
  next: GamePresentationModel,
): string[] {
  const before = new Map([...walkNodes(previous)].map((node) => [node.id, node]));
  const after = new Map([...walkNodes(next)].map((node) => [node.id, node]));
  const exists = (id: string) => before.has(id) || after.has(id);

  return scheduleEffects(effect).effects.flatMap(({ effect: { nodeId, ...details } }) => {
    const name = `The effect "${details.kind}" of "${nodeId}"`;
    if (!exists(nodeId)) return [`${name} needs a node of the new or the previous model.`];
    const isNew = !before.has(nodeId);
    const isGone = !after.has(nodeId);
    switch (details.kind) {
      case 'move': {
        const problems = [details.from, details.to].flatMap((id) =>
          id === undefined || exists(id) ? [] : [`${name} uses "${id}", which does not exist.`],
        );
        if (isNew && details.from === undefined) problems.push(`${name} needs "from".`);
        if (isGone && details.to === undefined) problems.push(`${name} needs "to".`);
        return problems;
      }
      case 'fade':
        return isNew || isGone ? [] : [`${name} needs a node that is new or gone.`];
      case 'flip':
        return before.get(nodeId)?.kind === 'card' && after.get(nodeId)?.kind === 'card'
          ? []
          : [`${name} needs a card in both models.`];
      case 'highlight':
        return isGone ? [`${name} needs a node of the new model.`] : [];
    }
  });
}
