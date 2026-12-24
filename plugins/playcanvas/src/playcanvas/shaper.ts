import * as pc from 'playcanvas';

/** A color as `#rrggbb`, or its three parts from 0 to 1. */
export type Paint = string | readonly [number, number, number];
export type Corner = readonly [number, number, number];

const parsed = new Map<string, readonly [number, number, number]>();
export function toRgb(paint: Paint): readonly [number, number, number] {
  if (typeof paint !== 'string') return paint;
  let color = parsed.get(paint);
  if (!color) {
    const at = (index: number) => parseInt(paint.slice(index, index + 2), 16) / 255;
    color = [at(1), at(3), at(5)];
    parsed.set(paint, color);
  }
  return color;
}
/** Goes from one color to another. */
export function mix(from: Paint, to: Paint, share: number): readonly [number, number, number] {
  const [a, b] = [toRgb(from), toRgb(to)];
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
}

export interface Style {
  readonly paint: Paint;
  /** How much the wind moves the top of the shape, from 0 to 1. The foot stands still. */
  readonly sway?: number;
  /** Changes the brightness of each facet by chance, from 0 to 1. */
  readonly grain?: number;
}

/**
 * Builds a mesh from simple shapes with flat facets, and colors in the vertices. All shapes of one
 * shaper become one mesh, so a tile with thirty trees is one draw call.
 */
export class Shaper {
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #colors: number[] = [];
  readonly #uvs: number[] = [];
  readonly #random: () => number;

  /** `random` gives numbers from 0 to 1. The same numbers give the same mesh. */
  constructor(random: () => number) {
    this.#random = random;
  }

  get triangles(): number {
    return this.#positions.length / 9;
  }

  /** A triangle, counterclockwise from outside. `sway` is for each corner. */
  triangle(
    corners: readonly [Corner, Corner, Corner],
    paint: Paint | readonly [Paint, Paint, Paint],
    options: {
      readonly sway?: readonly [number, number, number];
      readonly grain?: number;
      readonly uv?: readonly (readonly [number, number])[];
      /** One normal for each corner, for round things. */
      readonly normals?: readonly [Corner, Corner, Corner];
    } = {},
  ): void {
    const [a, b, c] = corners;
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-10) return;
    const light = 1 + (this.#random() - 0.5) * (options.grain ?? 0);
    const isOne = typeof paint === 'string' || typeof paint[0] === 'number';
    corners.forEach((corner, index) => {
      const own = isOne ? (paint as Paint) : (paint as readonly Paint[])[index];
      const [red, green, blue] = toRgb(own ?? '#ffffff');
      const normal = options.normals?.[index] ?? [nx / length, ny / length, nz / length];
      this.#positions.push(...corner);
      this.#normals.push(...normal);
      for (const part of [red, green, blue]) {
        this.#colors.push(Math.round(Math.min(1, Math.max(0, part * light)) * 255));
      }
      // The alpha of a vertex says how much the wind moves it.
      this.#colors.push(Math.round((options.sway?.[index] ?? 0) * 255));
      this.#uvs.push(...(options.uv?.[index] ?? [0, 0]));
    });
  }

  quad(a: Corner, b: Corner, c: Corner, d: Corner, { paint, grain = 0 }: Style): void {
    this.triangle([a, b, c], paint, { grain });
    this.triangle([a, c, d], paint, { grain });
  }

  /**
   * Rings of corners, one above the other, such as a trunk or a stone. A radius of 0 makes a tip.
   * Each ring has its own color.
   */
  lathe(
    at: Corner,
    rings: readonly {
      readonly y: number;
      readonly radius: number;
      readonly paint: Paint;
      /** Moves the ring to the side, for a bent trunk. */
      readonly shift?: readonly [number, number];
    }[],
    options: {
      readonly sides: number;
      readonly turn?: number;
      readonly sway?: number;
      /** How much the foot sways, for a thing that sits on something that sways. */
      readonly swayBelow?: number;
      readonly grain?: number;
      /** How uneven the rings are, from 0 to 1. */
      readonly rough?: number;
    },
  ): void {
    const { sides, turn = this.#random() * 6.28, sway = 0, grain = 0, rough = 0 } = options;
    const { swayBelow = 0 } = options;
    const height = Math.max(...rings.map(({ y }) => y), 0.001);
    const uneven = Array.from(
      { length: rings.length * sides },
      () => 1 + (this.#random() - 0.5) * rough,
    );
    const corner = (ring: number, side: number): Corner => {
      const { y, radius, shift = [0, 0] } = rings[ring] ?? { y: 0, radius: 0 };
      const angle = turn + (side / sides) * Math.PI * 2;
      const own = radius * (uneven[ring * sides + (side % sides)] ?? 1);
      return [
        at[0] + shift[0] + Math.cos(angle) * own,
        at[1] + y,
        at[2] + shift[1] - Math.sin(angle) * own,
      ];
    };
    const swayOf = (ring: number) =>
      swayBelow + (sway - swayBelow) * Math.max(0, (rings[ring]?.y ?? 0) / height) ** 1.5;
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const [low, high] = [rings[ring]?.paint ?? '#fff', rings[ring + 1]?.paint ?? '#fff'];
      const [foot, top] = [swayOf(ring), swayOf(ring + 1)];
      for (let side = 0; side < sides; side++) {
        const [a, b] = [corner(ring, side), corner(ring, side + 1)];
        const [c, d] = [corner(ring + 1, side + 1), corner(ring + 1, side)];
        this.triangle([a, b, c], [low, low, high], { grain, sway: [foot, foot, top] });
        this.triangle([a, c, d], [low, high, high], { grain, sway: [foot, top, top] });
      }
    }
  }

  /** A round lump with flat facets, such as a bush, a crown or a boulder. */
  lump(
    at: Corner,
    size: number | Corner,
    style: Style & {
      /** The color at the top. */
      readonly top?: Paint;
      /** How uneven it is, from 0 to 1. */
      readonly rough?: number;
      /** How much the foot sways, when the lump sits on a trunk. */
      readonly swayBelow?: number;
    },
  ): void {
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    const { paint, top = paint, rough = 0.25, sway = 0, swayBelow = 0, grain = 0.08 } = style;
    const turn = this.#random() * 6.28;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const points = SPHERE.points.map(([x, y, z]) => {
      const own = 1 + (this.#random() - 0.5) * rough;
      return {
        corner: [
          at[0] + (x * cos - z * sin) * sx * own,
          at[1] + y * sy * own,
          at[2] + (x * sin + z * cos) * sz * own,
        ] as Corner,
        up: (y + 1) / 2,
      };
    });
    for (const face of SPHERE.faces) {
      const three = face.map((index) => points[index] ?? { corner: at, up: 0 });
      const [a, b, c] = three;
      if (!a || !b || !c) continue;
      this.triangle(
        [a.corner, b.corner, c.corner],
        [mix(paint, top, a.up), mix(paint, top, b.up), mix(paint, top, c.up)],
        {
          grain,
          sway: [a, b, c].map(({ up }) => swayBelow + (sway - swayBelow) * up) as [
            number,
            number,
            number,
          ],
        },
      );
    }
  }

  /** The mesh for the graphics card. Destroy it when nothing shows it any more. */
  build(device: pc.GraphicsDevice): pc.Mesh {
    const mesh = new pc.Mesh(device);
    mesh.setPositions(this.#positions);
    mesh.setNormals(this.#normals);
    mesh.setColors32(this.#colors);
    mesh.setUvs(0, this.#uvs);
    mesh.setIndices(Uint32Array.from({ length: this.#positions.length / 3 }, (_, index) => index));
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  }
}

/** A ball of 80 triangles: the 20 faces of an icosahedron, each in four. */
const SPHERE = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const unit = ([x, y, z]: Corner): Corner => {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
  };
  const points: Corner[] = (
    [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ] as Corner[]
  ).map(unit);
  const faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ] as const;
  const middles = new Map<string, number>();
  const middle = (a: number, b: number): number => {
    const key = a < b ? `${String(a)} ${String(b)}` : `${String(b)} ${String(a)}`;
    let index = middles.get(key);
    if (index === undefined) {
      const [from, to] = [points[a] ?? [0, 0, 0], points[b] ?? [0, 0, 0]];
      index = points.push(unit([from[0] + to[0], from[1] + to[1], from[2] + to[2]])) - 1;
      middles.set(key, index);
    }
    return index;
  };
  return {
    faces: faces.flatMap(([a, b, c]) => {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ];
    }),
    points,
  };
})();
