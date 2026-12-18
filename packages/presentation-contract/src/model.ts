import type { Rectangle } from './geometry.js';
import type { Color, ModelNode, OverlayNode, SceneNode, ScreenPanel, WorldNode } from './nodes.js';

/** Increases when a renderer for the previous version could not show the model. */
export const PRESENTATION_VERSION = 1;

/**
 * Everything that one player sees at one moment of a match, as plain JSON data.
 *
 * It describes the picture after all animations. A renderer that gets only the newest model shows
 * the correct picture.
 */
export interface GamePresentationModel {
  readonly version: typeof PRESENTATION_VERSION;
  /** The revision of the match. */
  readonly revision: number;
  /** The board and everything on it. The player can move and zoom it with the camera. */
  readonly world: WorldModel;
  /** Hands, scores, and controls. They keep their place when the camera moves. */
  readonly screen: ScreenModel;
}

export interface WorldModel {
  /** The color behind everything. Without it, the page behind the game stays visible. */
  readonly background?: Color;
  /** Without it, the world starts in the top left corner of the screen, and does not move. */
  readonly camera?: CameraModel;
  readonly children: readonly WorldNode[];
}

export interface ScreenModel {
  readonly panels: readonly ScreenPanel[];
  /** Drawers and dialogs above the panels. A later one covers an earlier one. */
  readonly overlays?: readonly OverlayNode[];
}

/** What the player can look at. The player's own camera position stays in the renderer. */
export interface CameraModel {
  /** The part of the world that the player can reach. At first, the camera shows all of it. */
  readonly bounds: Rectangle;
  /** Keeps the edges of the screen free, for example for a hand of cards. */
  readonly insets?: Insets;
  /** How many times larger than the whole board the player can make it. The default is 4. */
  readonly maxZoom?: number;
  /** The camera shows the whole board again when this value changes, for example in a new round. */
  readonly resetKey?: string;
}

export interface Insets {
  readonly top?: number;
  readonly right?: number;
  readonly bottom?: number;
  readonly left?: number;
}

/** Goes through all nodes of a model. A parent comes before its children. */
export function* walkNodes({ world, screen }: GamePresentationModel): Generator<ModelNode, void> {
  yield* walk(world.children);
  yield* walk(screen.panels);
  yield* walk(screen.overlays ?? []);
}

function* walk(nodes: readonly ModelNode[]): Generator<ModelNode, void> {
  for (const node of nodes) {
    yield node;
    if ('children' in node) yield* walk(node.children);
  }
}

/** Finds a node of the world or of the panels. Overlays are not nodes that a renderer draws. */
export function findNode(model: GamePresentationModel, id: string): SceneNode | null {
  for (const node of walkNodes(model)) if (node.id === id && node.kind !== 'overlay') return node;
  return null;
}
