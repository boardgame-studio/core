import type { PresentationEffect, ScheduledEffect } from '@boardgame-studio/presentation-contract';
import type { Container } from 'pixi.js';
import type { LiftLayer, Pose } from '../scene/lift-layer.js';
import { getPlace } from '../scene/lift-layer.js';
import type { NodeView } from '../scene/node-view.js';
import type { SceneTree } from '../scene/scene-tree.js';
import { ease, getProgress, mixPoses, planEffects } from './motion.js';

/** In milliseconds. */
const LONGEST_STEP = 100;

/** A place that moves together with the board, or that stays on the screen. */
interface Anchor {
  readonly isInWorld: boolean;
  /** For a place on the board, in the units of the board. */
  readonly pose: Pose;
  /** The width on the screen or on the board, for a card. */
  readonly cardWidth: number | null;
}

interface Actor {
  readonly id: string;
  readonly view: NodeView;
  /** Where the node was, or `null` when it is new. */
  readonly before: Anchor | null;
  /** The previous model had the node, but the new one does not. */
  readonly isGone: boolean;
  /** The drawing from before the change, for a card that turns. */
  oldBody: Container | null;
  readonly effects: ScheduledEffect[];
}

/** What must be remembered before the tree gets the new model. */
export interface Preparation {
  readonly effects: readonly ScheduledEffect[];
  readonly duration: number;
  readonly anchors: ReadonlyMap<string, Anchor>;
  readonly actors: ReadonlyMap<string, Actor>;
  /** Nodes that the tree must not destroy yet. */
  readonly kept: ReadonlySet<string>;
}

interface Run extends Preparation {
  readonly finish: () => void;
}

export interface EffectPlayerOptions {
  readonly tree: SceneTree;
  readonly lifted: LiftLayer;
  readonly draw: () => void;
  readonly hasReducedMotion: () => boolean;
}

/** Animates the way from one model to the next. The tree already has the new model meanwhile. */
export class EffectPlayer {
  readonly #options: EffectPlayerOptions;
  /** How many times faster than planned. */
  speed = 1;
  #run: Run | null = null;
  #frame = 0;

  constructor(options: EffectPlayerOptions) {
    this.#options = options;
  }

  /** Call it before the tree gets the new model. `isGone` says which nodes are not in it. */
  prepare(effect: PresentationEffect, isGone: (id: string) => boolean): Preparation {
    const { tree, lifted, hasReducedMotion } = this.#options;
    const { effects, duration } = planEffects(effect, hasReducedMotion());
    const anchors = new Map<string, Anchor>();
    const remember = (id: string | undefined) => {
      const view = id === undefined ? null : tree.getView(id);
      if (id !== undefined && view)
        anchors.set(id, this.#createAnchor(id, view, lifted.getPose(view)));
    };
    const actors = new Map<string, Actor>();
    const kept = new Set<string>();
    for (const scheduled of effects) {
      const { effect: current } = scheduled;
      remember(current.nodeId);
      if (current.kind === 'move') {
        remember(current.from);
        remember(current.to);
      }
      const view = tree.getView(current.nodeId);
      if (!view || actors.has(current.nodeId)) continue;
      const actor: Actor = {
        id: current.nodeId,
        view,
        before: anchors.get(current.nodeId) ?? null,
        isGone: isGone(current.nodeId),
        oldBody: null,
        effects: [],
      };
      actors.set(actor.id, actor);
      if (actor.isGone) for (const id of tree.getFamily(actor.id)) if (isGone(id)) kept.add(id);
    }
    for (const actor of actors.values()) {
      if (actor.isGone) lifted.lift(actor.view);
      else if (
        effects.some(({ effect: { kind, nodeId } }) => kind === 'flip' && nodeId === actor.id)
      ) {
        actor.oldBody = actor.view.keepDrawing();
      }
    }
    return { effects, duration, anchors, actors, kept };
  }

  /** Plays the animation. The promise resolves when the picture is complete. */
  play(preparation: Preparation): Promise<void> {
    const { tree, lifted } = this.#options;
    const actors = new Map(preparation.actors);
    for (const scheduled of preparation.effects) {
      const id = scheduled.effect.nodeId;
      const view = actors.get(id)?.view ?? tree.getView(id);
      // An effect of an unknown node changes nothing.
      if (!view) continue;
      const actor = actors.get(id) ?? {
        id,
        view,
        before: null,
        isGone: false,
        oldBody: null,
        effects: [],
      };
      actors.set(id, actor);
      actor.effects.push(scheduled);
      if (scheduled.effect.kind === 'move' || scheduled.effect.kind === 'fade') lifted.lift(view);
    }
    return new Promise((resolve) => {
      this.#run = { ...preparation, actors, finish: resolve };
      // In a hidden page, the browser shows no frames, and the match would wait.
      if (document.visibilityState === 'hidden' || preparation.duration === 0) this.skip();
      else this.#show();
    });
  }

  /** Ends the animation. The picture of the new model is complete then. */
  skip(): void {
    const run = this.#run;
    if (!run) return;
    this.#run = null;
    cancelAnimationFrame(this.#frame);
    document.removeEventListener('visibilitychange', this.#leavePage);
    for (const actor of run.actors.values()) this.#release(actor, run);
    this.#options.draw();
    run.finish();
  }

  /** The speed can change during an animation, so the time is counted from frame to frame. */
  #show(): void {
    let last = performance.now();
    let time = 0;
    const step = () => {
      const run = this.#run;
      if (!run) return;
      const now = performance.now();
      // A slow frame makes the animation longer, but never hides it.
      time += Math.min(now - last, LONGEST_STEP) * this.speed;
      last = now;
      if (time >= run.duration) {
        this.skip();
        return;
      }
      for (const actor of run.actors.values()) this.#pose(actor, run, time);
      this.#options.draw();
      this.#frame = requestAnimationFrame(step);
    };
    document.addEventListener('visibilitychange', this.#leavePage);
    step();
  }

  /** A hidden page gets no frames, so the animation would never end. */
  readonly #leavePage = (): void => {
    if (document.visibilityState === 'hidden') this.skip();
  };

  #release(actor: Actor, { kept }: Run): void {
    const { tree, lifted } = this.#options;
    const { view } = actor;
    lifted.drop(view);
    if (!view.root.destroyed) {
      view.content.visible = true;
      view.body.scale.x = 1;
      view.body.visible = true;
      view.setHighlight(null, 0);
    }
    actor.oldBody?.destroy({ children: true });
    if (actor.isGone) tree.destroyKept([...kept]);
  }

  /** Shows one node at a moment of the animation. */
  #pose(actor: Actor, run: Run, time: number): void {
    const { lifted } = this.#options;
    const { view, isGone } = actor;
    const last = (kind: string) =>
      actor.effects.findLast(({ effect, start }) => effect.kind === kind && start <= time);

    const moves = actor.effects.filter(({ effect }) => effect.kind === 'move');
    const move = last('move') ?? moves[0];
    if (move) lifted.move(view, this.#getMovePose(actor, move, run, ease(getProgress(move, time))));

    const fade = last('fade') ?? actor.effects.find(({ effect }) => effect.kind === 'fade');
    if (fade) {
      const progress = getProgress(fade, time);
      const { opacity } = isGone && actor.before ? actor.before.pose : getPlace(view);
      const place = move ? {} : (this.#getRestingPose(actor) ?? {});
      lifted.move(view, { ...place, opacity: opacity * (isGone ? 1 - progress : progress) });
    }

    // A new node waits for its turn, and a node that is gone disappears when it arrives.
    const isWaiting = !actor.before && moves.length > 0 && time < (moves[0]?.start ?? 0);
    const lastMove = moves.at(-1);
    view.content.visible = !isWaiting && !(isGone && lastMove && time >= lastMove.end);

    if (actor.oldBody) {
      const flip = actor.effects.find(({ effect }) => effect.kind === 'flip');
      const progress = flip ? ease(getProgress(flip, time)) : 1;
      actor.oldBody.visible = progress < 0.5;
      view.body.visible = progress >= 0.5;
      actor.oldBody.scale.x = view.body.scale.x = Math.max(Math.abs(1 - 2 * progress), 0.01);
    }

    const highlight = last('highlight');
    if (highlight?.effect.kind === 'highlight') {
      const strength = Math.sin(getProgress(highlight, time) * Math.PI);
      view.setHighlight(highlight.effect.color ?? '#f7c948', strength);
    }
  }

  #getMovePose(
    actor: Actor,
    { effect }: ScheduledEffect,
    { anchors }: Run,
    progress: number,
  ): Pose {
    if (effect.kind !== 'move') return getPlace(actor.view);
    const { tree } = this.#options;
    const rest = this.#getRestingPose(actor) ?? getPlace(actor.view);

    /** Takes the place of another node. Only a card also takes the size of another card. */
    const takePlace = (id: string, isStart: boolean): Pose | null => {
      const view = tree.getView(id);
      const now = view && this.#createAnchor(id, view, getPlace(view));
      const before = anchors.get(id) ?? null;
      const anchor = isStart ? (before ?? now) : (now ?? before);
      if (!anchor) return null;
      const { x, y, scaleX, rotation } = this.#toStage(anchor);
      const own = actor.view.cardWidth;
      if (anchor.cardWidth === null || own === null) return { ...rest, x, y };
      const scale = (anchor.cardWidth * scaleX) / own;
      return { ...rest, x, y, rotation, scaleX: scale, scaleY: scale };
    };
    const from =
      (effect.from === undefined ? null : takePlace(effect.from, true)) ??
      (actor.before ? this.#toStage(actor.before) : rest);
    const to = (effect.to === undefined ? null : takePlace(effect.to, false)) ?? rest;
    return mixPoses(from, to, progress);
  }

  /** Where a node is without an effect: its place in the new model, or its last one. */
  #getRestingPose(actor: Actor): Pose | null {
    if (!actor.isGone) return getPlace(actor.view);
    return actor.before && this.#toStage(actor.before);
  }

  #createAnchor(id: string, view: NodeView, pose: Pose): Anchor {
    const { tree } = this.#options;
    const isInWorld = tree.isInWorld(id);
    const { x, y } = tree.world.position;
    const scale = tree.world.scale.x;
    return {
      isInWorld,
      cardWidth: view.cardWidth,
      pose: isInWorld
        ? {
            ...pose,
            x: (pose.x - x) / scale,
            y: (pose.y - y) / scale,
            scaleX: pose.scaleX / scale,
            scaleY: pose.scaleY / scale,
          }
        : pose,
    };
  }

  /** The player can move the camera during an animation. */
  #toStage({ isInWorld, pose }: Anchor): Pose {
    if (!isInWorld) return pose;
    const { position, scale } = this.#options.tree.world;
    return {
      ...pose,
      x: pose.x * scale.x + position.x,
      y: pose.y * scale.x + position.y,
      scaleX: pose.scaleX * scale.x,
      scaleY: pose.scaleY * scale.x,
    };
  }
}
