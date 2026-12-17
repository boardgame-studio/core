/** One value inside of a larger one, and how it differs from before. */
export interface TreeNode {
  readonly key: string;
  readonly value: unknown;
  /** `undefined` when there is no such value, or nothing to compare with. */
  readonly before: unknown;
  readonly change: 'none' | 'added' | 'removed' | 'changed';
}

/** Says whether a value contains others. */
export function isContainer(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/**
 * Lists the values inside of a node, also those that are gone.
 *
 * Nothing inside of a new or removed value is marked, because the value itself is.
 */
export function getChildren({ value, before, change }: TreeNode): TreeNode[] {
  if (!isContainer(value)) return [];
  const earlier = change === 'changed' && isContainer(before) ? before : null;
  const keys = new Set([...Object.keys(value), ...Object.keys(earlier ?? {})]);
  return [...keys].map((key) => {
    const child = (value as Record<string, unknown>)[key];
    if (!earlier) return { key, value: child, before: undefined, change: 'none' };
    return compare(key, value, earlier);
  });
}

/** Creates the root of a tree. Without `before`, nothing is marked. */
export function createTree(value: unknown, before: { readonly value: unknown } | null): TreeNode {
  if (!before) return { key: '', value, before: undefined, change: 'none' };
  const change = isSame(value, before.value) ? 'none' : 'changed';
  return { key: '', value, before: before.value, change };
}

function compare(key: string, now: object, earlier: object): TreeNode {
  const value = (now as Record<string, unknown>)[key];
  const before = (earlier as Record<string, unknown>)[key];
  if (!Object.hasOwn(now, key)) return { key, value: before, before, change: 'removed' };
  if (!Object.hasOwn(earlier, key)) return { key, value, before: undefined, change: 'added' };
  return { key, value, before, change: isSame(value, before) ? 'none' : 'changed' };
}

/** Compares JSON data. */
export function isSame(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!isContainer(a) || !isContainer(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        isSame((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

export interface TreeFilter {
  /** A part of a key or of a value, in any case. */
  readonly text: string;
  readonly onlyChanges: boolean;
}

/** Says whether the filter shows the node because of itself or of something inside. */
export function matches(node: TreeNode, filter: TreeFilter): boolean {
  if (filter.onlyChanges && node.change === 'none') return false;
  if (filter.text === '' || isHit(node, filter.text)) return true;
  return getChildren(node).some((child) => matches(child, filter));
}

/** Says whether the key or the value itself contains the text. */
export function isHit({ key, value }: TreeNode, text: string): boolean {
  if (text === '') return false;
  const wanted = text.toLowerCase();
  return (
    key.toLowerCase().includes(wanted) ||
    (!isContainer(value) && String(value).toLowerCase().includes(wanted))
  );
}

/** Describes a value in one short line. */
export function summarize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.length}]`;
  if (isContainer(value)) return `{${Object.keys(value).length}}`;
  return JSON.stringify(value);
}
