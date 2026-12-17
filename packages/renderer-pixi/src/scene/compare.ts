import type { GamePresentationModel, SceneNode } from '@boardgame-studio/presentation-contract';

/** The two areas of the picture. They are the parents of the nodes without a parent. */
export const WORLD = Symbol('world');
export const SCREEN = Symbol('screen');

export type ParentId = string | typeof WORLD | typeof SCREEN;

export interface SceneEntry {
  readonly node: SceneNode;
  readonly parent: ParentId;
}

/** All nodes of a model by their ID. A parent comes before its children. */
export type Scene = ReadonlyMap<string, SceneEntry>;

export const EMPTY_SCENE: Scene = new Map();

/** What is different between two models. A node that changed its kind is removed and created. */
export interface SceneChanges {
  readonly removed: readonly string[];
  /** A parent comes before its children. */
  readonly created: readonly SceneEntry[];
  /** Nodes that changed themselves. A change of their children does not count. */
  readonly updated: readonly SceneEntry[];
  /** Parents with other children than before, or with another order. */
  readonly arranged: readonly {
    readonly parent: ParentId;
    /** From the back to the front. */
    readonly children: readonly string[];
  }[];
}

export function toScene({ world, screen }: GamePresentationModel): Scene {
  const scene = new Map<string, SceneEntry>();
  const add = (nodes: readonly SceneNode[], parent: ParentId) => {
    for (const node of nodes) {
      scene.set(node.id, { node, parent });
      if ('children' in node) add(node.children, node.id);
    }
  };
  add(world.children, WORLD);
  add(screen.panels, SCREEN);
  return scene;
}

export function compareScenes(previous: Scene, next: Scene): SceneChanges {
  const removed: string[] = [];
  const created: SceneEntry[] = [];
  const updated: SceneEntry[] = [];
  const isReplaced = (id: string, { node }: SceneEntry) =>
    previous.get(id)?.node.kind !== node.kind;

  for (const [id, { node }] of previous) {
    if (next.get(id)?.node.kind !== node.kind) removed.push(id);
  }
  for (const [id, entry] of next) {
    const before = previous.get(id);
    if (!before || isReplaced(id, entry)) created.push(entry);
    else if (!isSameNode(before.node, entry.node)) updated.push(entry);
  }

  const before = getFamilies(previous);
  const arranged = [...getFamilies(next)]
    .filter(([parent, children]) => {
      const old = before.get(parent) ?? [];
      if (children.length !== old.length || children.some((id, at) => old[at] !== id)) return true;
      // A new object needs its children, and a parent needs its new objects.
      return [parent, ...children].some((id) => {
        const entry = typeof id === 'string' ? next.get(id) : undefined;
        return typeof id === 'string' && entry !== undefined && isReplaced(id, entry);
      });
    })
    .map(([parent, children]): SceneChanges['arranged'][number] => ({ parent, children }));
  return { removed, created, updated, arranged };
}

/** Returns the children of each parent, from the back to the front. */
function getFamilies(scene: Scene): Map<ParentId, string[]> {
  const families = new Map<ParentId, SceneNode[]>([
    [WORLD, []],
    [SCREEN, []],
  ]);
  for (const { node, parent } of scene.values()) {
    families.get(parent)?.push(node);
    if ('children' in node) families.set(node.id, []);
  }
  return new Map(
    [...families].map(([parent, children]) => [
      parent,
      // Sorting keeps the order of nodes in the same layer.
      children.sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0)).map(({ id }) => id),
    ]),
  );
}

function isSameNode(a: SceneNode, b: SceneNode): boolean {
  return isSame({ ...a, children: null }, { ...b, children: null });
}

/** Compares plain JSON data. A field with the value `undefined` is the same as no field. */
export function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return (
    Object.keys(left).every((key) => isSame(left[key], right[key])) &&
    Object.keys(right).every((key) => key in left || right[key] === undefined)
  );
}
