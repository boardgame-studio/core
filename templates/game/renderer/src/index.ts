import { createSceneRenderer } from '@boardgame-studio/scene-renderer';
import adapter from './adapter.js';

/**
 * The renderer of the game. The scene toolkit turns the adapter into a renderer, drawn with Pixi.
 * A renderer can also be written by hand with `defineRenderer`.
 */
export default createSceneRenderer(adapter);
