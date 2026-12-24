/** A line from the eye through the pointer. The direction has the length 1. */
export interface Ray {
  readonly origin: Point;
  readonly direction: Point;
}
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A thing that the pointer can find, as an upright cylinder. */
export interface Target<Id> {
  readonly id: Id;
  /** The middle of its foot. */
  readonly at: Point;
  readonly radius: number;
  readonly height: number;
}

/** Where a ray meets a level plane, or `null` when it does not. */
export function hitLevel({ origin, direction }: Ray, y: number): Point | null {
  const distance = (y - origin.y) / direction.y;
  if (!Number.isFinite(distance) || distance <= 0) return null;
  return { x: origin.x + direction.x * distance, y, z: origin.z + direction.z * distance };
}

function distanceTo({ origin, direction }: Ray, target: Target<unknown>): number | null {
  const { at, radius, height } = target;
  const [x, z] = [origin.x - at.x, origin.z - at.z];
  const a = direction.x ** 2 + direction.z ** 2;
  const b = x * direction.x + z * direction.z;
  const c = x * x + z * z - radius * radius;
  const root = b * b - a * c;
  if (a > 1e-9 && root < 0) return null;
  const [near, far] =
    a > 1e-9
      ? [(-b - Math.sqrt(root)) / a, (-b + Math.sqrt(root)) / a]
      : c <= 0
        ? [-Infinity, Infinity]
        : [Infinity, -Infinity];
  const [top, foot] = [(at.y + height - origin.y) / direction.y, (at.y - origin.y) / direction.y];
  const enter = Math.max(near, Math.min(top, foot));
  const leave = Math.min(far, Math.max(top, foot));
  return leave >= Math.max(enter, 0) ? Math.max(enter, 0) : null;
}

/**
 * The first target on the ray. It needs no picture, so it costs nothing on the graphics card and
 * works for each movement of the pointer.
 */
export function pick<Id>(ray: Ray, targets: Iterable<Target<Id>>): Id | null {
  let best: { id: Id; distance: number } | null = null;
  for (const target of targets) {
    const distance = distanceTo(ray, target);
    if (distance !== null && (best === null || distance < best.distance)) {
      best = { id: target.id, distance };
    }
  }
  return best?.id ?? null;
}
