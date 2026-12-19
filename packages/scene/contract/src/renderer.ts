import type { PresentationEffect } from './effects.js';
import type { InteractionIntent } from './intent.js';
import type { Size } from './layout.js';
import type { GamePresentationModel } from './model.js';

/**
 * Shows presentation models and reports what the player does.
 *
 * `Target` is where the renderer draws, such as an HTML element.
 */
export interface GameRenderer<Target = unknown> {
  /** Starts the renderer. Call it once, before everything else except `onIntent`. */
  mount(target: Target): Promise<void>;

  /**
   * Shows a model. The promise resolves when the picture is complete.
   *
   * With an effect, the picture first changes from the previous model to this one. A newer model
   * ends a running animation, and the promise of the older model then resolves early.
   */
  render(model: GamePresentationModel, effect?: PresentationEffect | null): Promise<void>;

  /** Ends a running animation, so that the newest model is complete. */
  skipEffects(): void;

  /**
   * Returns a function that removes the listener.
   *
   * After `drag-end`, the node stays where it was dropped until the next model. Render the current
   * model again when nothing has changed, and the node returns to its place.
   */
  onIntent(listener: (intent: InteractionIntent) => void): () => void;

  resize(size: Size): void;

  /** Removes everything from the target and frees all resources. */
  destroy(): Promise<void>;
}
