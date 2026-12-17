import type { PresentationEffect } from './effects.js';
import type { Size } from './layout.js';
import type { GamePresentationModel } from './model.js';

/** An example to test a renderer with. The files are in the `fixtures` folder of this package. */
export interface PresentationFixture {
  readonly description: string;
  readonly screen: Size;
  /** The picture before `model`, for an example that contains an animation. */
  readonly previous: GamePresentationModel | null;
  readonly model: GamePresentationModel;
  readonly effect: PresentationEffect | null;
}
