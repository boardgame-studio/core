import type {
  GamePresentationModel,
  InteractionBinding,
  SceneNode,
} from '@boardgame-studio/presentation-contract';

/** What assistive technology gets to know about one node. */
export interface AccessibleItem {
  readonly id: string;
  readonly role: 'button' | 'group' | 'image' | 'text';
  readonly label: string;
  readonly isDisabled: boolean;
  /** For a node that can be marked. */
  readonly isSelected: boolean | null;
  readonly canClick: boolean;
  readonly canDrag: boolean;
  readonly children: readonly AccessibleItem[];
}

/**
 * Describes a model as a tree of things to read and to use. Hands and controls come first, and then
 * the board.
 *
 * `targets` are places where the player can drop what they carry. They become buttons meanwhile.
 */
export function describeModel(
  { world, screen }: GamePresentationModel,
  targets: ReadonlySet<string> = new Set(),
): AccessibleItem[] {
  const describeAll = (nodes: readonly SceneNode[]): AccessibleItem[] => nodes.flatMap(describe);

  const describe = (node: SceneNode): AccessibleItem[] => {
    if (node.visible === false) return [];
    const { id, interaction } = node;
    const label = node.label ?? ('text' in node ? node.text : '');
    const item = { ...getState(interaction), id, label, children: [] };
    if (targets.has(id)) {
      return [
        {
          ...item,
          role: 'button',
          isDisabled: false,
          isSelected: null,
          canClick: true,
          canDrag: false,
        },
      ];
    }
    if (interaction) return [{ ...item, role: 'button' }];
    const children = 'children' in node ? describeAll(node.children) : [];
    if (label === '') return children;
    if (!('children' in node)) return [{ ...item, role: node.kind === 'text' ? 'text' : 'image' }];
    // The label of a group replaces what is in it, unless there is something to use.
    return hasButton(children)
      ? [{ ...item, role: 'group', children }]
      : [{ ...item, role: 'image' }];
  };
  return [...describeAll(screen.panels), ...describeAll(world.children)];
}

function hasButton(items: readonly AccessibleItem[]): boolean {
  return items.some(({ role, children }) => role === 'button' || hasButton(children));
}

function getState({ activate, select, drag, disabled }: InteractionBinding = {}) {
  return {
    isDisabled: disabled === true,
    isSelected: select ? select.selected : null,
    canClick: activate === true || select !== undefined,
    canDrag: drag !== undefined,
  };
}
