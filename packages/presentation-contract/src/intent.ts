import { walkNodes, type GamePresentationModel } from './model.js';
import type { ModelNode, OverlayNode } from './nodes.js';

/**
 * Something that a player did, without its meaning in the game. The game's adapter knows whether
 * it is a move.
 */
export type InteractionIntent =
  | { readonly type: 'activate'; readonly nodeId: string }
  | { readonly type: 'select'; readonly nodeId: string }
  | { readonly type: 'drag-end'; readonly nodeId: string; readonly targetId: string }
  /** The player closed a drawer or a dialog. */
  | { readonly type: 'dismiss'; readonly nodeId: string };

/**
 * Checks that a model offers an action. An intent can arrive late, when the player already sees
 * another model.
 */
export function isIntentOffered(model: GamePresentationModel, intent: InteractionIntent): boolean {
  const dialog = getOpenDialog(model);
  if (intent.type === 'dismiss') {
    const overlay = (model.screen.overlays ?? []).find(({ id }) => id === intent.nodeId);
    return (
      overlay !== undefined &&
      overlay.dismissible !== false &&
      (dialog === null || dialog === overlay)
    );
  }
  // Nothing behind an open dialog can be used.
  const scope = dialog
    ? { world: { children: [] }, screen: { panels: [], overlays: [dialog] } }
    : model;
  const found = findVisibleNode(scope, intent.nodeId);
  const interaction = found && 'interaction' in found ? found.interaction : undefined;
  if (!interaction || interaction.disabled) return false;
  switch (intent.type) {
    case 'activate':
      return interaction.activate === true;
    case 'select':
      return interaction.select !== undefined;
    case 'drag-end':
      return (
        interaction.drag?.targets.includes(intent.targetId) === true &&
        findVisibleNode(scope, intent.targetId) !== null
      );
  }
}

/** Returns the dialog in front, which blocks everything behind it, or `null`. */
export function getOpenDialog({
  screen,
}: Pick<GamePresentationModel, 'screen'>): OverlayNode | null {
  return (screen.overlays ?? []).findLast(({ style }) => style === 'dialog') ?? null;
}

/** Finds a node unless it, or something around it, is invisible. */
function findVisibleNode(
  { world, screen }: Pick<GamePresentationModel, 'world' | 'screen'>,
  id: string,
): ModelNode | null {
  const search = (nodes: readonly ModelNode[]): ModelNode | null => {
    for (const node of nodes) {
      if ('visible' in node && !node.visible) continue;
      if (node.id === id) return node;
      const found = 'children' in node ? search(node.children) : null;
      if (found) return found;
    }
    return null;
  };
  return search(world.children) ?? search(screen.panels) ?? search(screen.overlays ?? []);
}

/** Lists everything that the player can do now. */
export function listOfferedIntents(model: GamePresentationModel): InteractionIntent[] {
  return [...walkNodes(model)]
    .flatMap((node): InteractionIntent[] => {
      const nodeId = node.id;
      if (node.kind === 'overlay') return [{ type: 'dismiss', nodeId }];
      if (!node.interaction) return [];
      return [
        { type: 'activate', nodeId },
        { type: 'select', nodeId },
        ...(node.interaction.drag?.targets ?? []).map((targetId): InteractionIntent => ({
          type: 'drag-end',
          nodeId,
          targetId,
        })),
      ];
    })
    .filter((intent) => isIntentOffered(model, intent));
}
