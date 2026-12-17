import { walkNodes, type GamePresentationModel } from './model.js';
import type { SceneNode } from './nodes.js';

/**
 * Something that a player did, without its meaning in the game. The game's adapter knows whether
 * it is a move.
 */
export type InteractionIntent =
  | { readonly type: 'activate'; readonly nodeId: string }
  | { readonly type: 'select'; readonly nodeId: string }
  | { readonly type: 'drag-end'; readonly nodeId: string; readonly targetId: string };

/**
 * Checks that a model offers an action. An intent can arrive late, when the player already sees
 * another model.
 */
export function isIntentOffered(model: GamePresentationModel, intent: InteractionIntent): boolean {
  const interaction = findVisibleNode(model, intent.nodeId)?.interaction;
  if (!interaction || interaction.disabled) return false;
  switch (intent.type) {
    case 'activate':
      return interaction.activate === true;
    case 'select':
      return interaction.select !== undefined;
    case 'drag-end':
      return (
        interaction.drag?.targets.includes(intent.targetId) === true &&
        findVisibleNode(model, intent.targetId) !== null
      );
  }
}

/** Finds a node unless it, or something around it, is invisible. */
function findVisibleNode({ world, screen }: GamePresentationModel, id: string): SceneNode | null {
  const search = (nodes: readonly SceneNode[]): SceneNode | null => {
    for (const node of nodes) {
      if (node.visible === false) continue;
      if (node.id === id) return node;
      const found = 'children' in node ? search(node.children) : null;
      if (found) return found;
    }
    return null;
  };
  return search(world.children) ?? search(screen.panels);
}

/** Lists everything that the player can do now. */
export function listOfferedIntents(model: GamePresentationModel): InteractionIntent[] {
  return [...walkNodes(model)]
    .flatMap(({ id: nodeId, interaction }): InteractionIntent[] => [
      { type: 'activate', nodeId },
      { type: 'select', nodeId },
      ...(interaction?.drag?.targets ?? []).map((targetId): InteractionIntent => ({
        type: 'drag-end',
        nodeId,
        targetId,
      })),
    ])
    .filter((intent) => isIntentOffered(model, intent));
}
