import type { Point, SceneNode, Size } from '@boardgame-studio/presentation-contract';

export type Outline =
  | {
      readonly type: 'box';
      readonly x: number;
      readonly y: number;
      readonly size: Size;
      readonly radius: number;
    }
  | { readonly type: 'circle'; readonly radius: number }
  | { readonly type: 'polygon'; readonly points: readonly Point[] };

/**
 * Returns the edge of a node, as seen from its own position. A group has none, because its children
 * have their own.
 *
 * `size` is needed for nodes whose size depends on a text or on their children.
 */
export function getOutline(node: SceneNode, size: Size | null): Outline | null {
  switch (node.kind) {
    case 'group':
      return null;
    case 'container':
      return size && { type: 'box', x: 0, y: 0, size, radius: node.background?.radius ?? 0 };
    case 'table':
      return size && { type: 'box', x: 0, y: 0, size, radius: 0 };
    case 'shape':
      if (node.form.type === 'circle') return { type: 'circle', radius: node.form.radius };
      if (node.form.type === 'polygon') return { type: 'polygon', points: node.form.points };
      return centered(node.form, node.form.radius ?? 0);
    case 'card':
      return centered(node, Math.min(node.width, node.height) * 0.09);
    case 'sprite':
      return centered(node, 0);
    case 'button':
    case 'text':
      return size && centered(size, node.kind === 'button' ? 8 : 0);
  }
}

function centered({ width, height }: Size, radius: number): Outline {
  return { type: 'box', x: -width / 2, y: -height / 2, size: { width, height }, radius };
}

export function contains(outline: Outline, { x, y }: Point): boolean {
  switch (outline.type) {
    case 'box': {
      const { size } = outline;
      const [right, bottom] = [outline.x + size.width, outline.y + size.height];
      return x >= outline.x && x <= right && y >= outline.y && y <= bottom;
    }
    case 'circle':
      return Math.hypot(x, y) <= outline.radius;
    case 'polygon': {
      // A line from the point to the right crosses the edge of a polygon an odd number of times.
      const { points } = outline;
      let isInside = false;
      points.forEach((a, index) => {
        const b = points.at(index - 1) ?? a;
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
          isInside = !isInside;
        }
      });
      return isInside;
    }
  }
}
