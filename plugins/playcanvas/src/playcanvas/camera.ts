import { easeInOut } from './motion.js';
import { hitLevel, type Ray } from './pick.js';
import type { Stage } from './stage.js';

/** Where a camera looks from. Angles are in degrees. */
export interface Pose {
  /** The middle of the picture. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Around the table: 0 looks away from the player. */
  readonly turn: number;
  /** Above the table: 90 looks straight down. */
  readonly tilt: number;
  readonly distance: number;
}

export interface CameraOptions {
  readonly stage: Stage;
  readonly pose: Pose;
  readonly tilt?: readonly [number, number];
  readonly distance?: readonly [number, number];
  /** A click or a tap that did not move the camera. */
  readonly onTap?: (ray: Ray, event: PointerEvent) => void;
  /** The pointer moves over the table, or leaves it. */
  readonly onPoint?: (ray: Ray | null, event: PointerEvent) => void;
}

export interface CameraControl {
  readonly pose: Pose;
  /** How far the middle may go from a place, such as the board of a player. */
  setLimits: (limits: { readonly x: number; readonly z: number; readonly radius: number }) => void;
  /** Flies to another pose. What is missing stays as it is. */
  readonly flyTo: (pose: Partial<Pose>, duration?: number) => Promise<void>;
  readonly stop: () => void;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const RAD = Math.PI / 180;

/**
 * A camera on an arm above the table. Drag to move, with the right button or two fingers to turn,
 * and the wheel or two fingers to come closer. On the focused canvas the arrows move, Q and E turn,
 * and + and - change the distance.
 */
export function createCamera(options: CameraOptions): CameraControl {
  const { stage, tilt: [flat, steep] = [22, 82], distance: [close, wide] = [5, 40] } = options;
  const { canvas, camera, sun, motion } = stage;
  let goal: Pose = options.pose;
  let now: Pose = goal;
  let limits = { x: goal.x, z: goal.z, radius: 30 };
  /** Rises with each flight and each touch, so that an older flight stops. */
  let flight = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  const keys = new Set<string>();
  let moved = 0;

  const change = (next: Partial<Pose>) => {
    const pose = { ...goal, ...next };
    const [dx, dz] = [pose.x - limits.x, pose.z - limits.z];
    const far = Math.max(1, Math.hypot(dx, dz) / limits.radius);
    goal = {
      ...pose,
      x: limits.x + dx / far,
      z: limits.z + dz / far,
      tilt: clamp(pose.tilt, flat, steep),
      distance: clamp(pose.distance, close, wide),
    };
    stage.wake();
  };
  /** Moves the middle by steps to the right and away, as the player sees them. */
  const slide = (right: number, away: number) => {
    const [sin, cos] = [Math.sin(goal.turn * RAD), Math.cos(goal.turn * RAD)];
    change({ x: goal.x + right * cos - away * sin, z: goal.z - right * sin - away * cos });
  };

  const removeStep = stage.onFrame((seconds) => {
    if (keys.size > 0) {
      flight++;
      const step = goal.distance * seconds * 0.7;
      const has = (key: string) => (keys.has(key) ? 1 : 0);
      slide(
        (has('ArrowRight') - has('ArrowLeft')) * step,
        (has('ArrowUp') - has('ArrowDown')) * step,
      );
      change({
        turn: goal.turn + (has('q') - has('e')) * seconds * 90,
        distance: goal.distance * (1 + (has('-') - has('+') - has('=')) * seconds),
      });
    }
    const share = 1 - Math.exp(-seconds * 14);
    const near = (from: number, to: number) => from + (to - from) * share;
    now = {
      x: near(now.x, goal.x),
      y: near(now.y, goal.y),
      z: near(now.z, goal.z),
      turn: near(now.turn, goal.turn),
      tilt: near(now.tilt, goal.tilt),
      distance: near(now.distance, goal.distance),
    };
    place();
  });
  function place() {
    const { x, y, z, turn, tilt, distance } = now;
    const reach = Math.cos(tilt * RAD) * distance;
    camera.setPosition(
      x + Math.sin(turn * RAD) * reach,
      y + Math.sin(tilt * RAD) * distance,
      z + Math.cos(turn * RAD) * reach,
    );
    camera.lookAt(x, y, z);
    const fog = camera.camera?.fog;
    if (fog) {
      fog.start = distance * 1.5;
      fog.end = distance * 3.6 + 10;
    }
    // The shadow map covers what the player sees, so that it stays sharp from near.
    if (sun.light) sun.light.shadowDistance = distance * 2.1 + 6;
  }
  place();

  /** The place under a pointer, on the level of the middle. */
  const under = (x: number, y: number) => hitLevel(stage.rayAt(x, y), goal.y);
  const handleDown = (event: PointerEvent) => {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) moved = 0;
    else moved = Infinity;
  };
  const handleMove = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId);
    if (!last) {
      if (event.pointerType !== 'touch') {
        options.onPoint?.(stage.rayAt(event.clientX, event.clientY), event);
      }
      return;
    }
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    moved += Math.hypot(dx, dy);
    if (moved < 6) return;
    flight++;
    const size = canvas.clientHeight;
    if (pointers.size >= 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const [ax, ay] = [last.x - other.x, last.y - other.y];
        const [bx, by] = [event.clientX - other.x, event.clientY - other.y];
        const angle = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) / RAD;
        change({
          distance: goal.distance * clamp(Math.hypot(ax, ay) / Math.hypot(bx, by), 0.8, 1.25),
          turn: goal.turn + angle,
          tilt: goal.tilt + (dy / size) * 45,
        });
      }
    } else if (event.buttons & 2 || event.shiftKey) {
      change({ turn: goal.turn - (dx / size) * 160, tilt: goal.tilt + (dy / size) * 90 });
    } else {
      const [from, to] = [under(last.x, last.y), under(event.clientX, event.clientY)];
      if (from && to) {
        const most = goal.distance * 0.25;
        change({
          x: goal.x + clamp(from.x - to.x, -most, most),
          z: goal.z + clamp(from.z - to.z, -most, most),
        });
      }
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const handleUp = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && moved < 6 && event.button === 0) {
      options.onTap?.(stage.rayAt(event.clientX, event.clientY), event);
    }
  };
  const handleLeave = (event: PointerEvent) => {
    options.onPoint?.(null, event);
  };
  const handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    flight++;
    change({ distance: goal.distance * Math.exp(clamp(event.deltaY, -120, 120) * 0.0016) });
  };
  const handleKey = (event: KeyboardEvent) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'q', 'e', '+', '=', '-'].includes(key))
      return;
    if (event.type === 'keydown') keys.add(key);
    else keys.delete(key);
    event.preventDefault();
    stage.wake();
  };
  const forget = () => {
    keys.clear();
  };
  const stopMenu = (event: Event) => {
    event.preventDefault();
  };
  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', handleDown);
  canvas.addEventListener('pointermove', handleMove);
  canvas.addEventListener('pointerup', handleUp);
  canvas.addEventListener('pointercancel', handleUp);
  canvas.addEventListener('pointerleave', handleLeave);
  canvas.addEventListener('wheel', handleWheel, { passive: false });
  canvas.addEventListener('keydown', handleKey);
  canvas.addEventListener('keyup', handleKey);
  canvas.addEventListener('blur', forget);
  canvas.addEventListener('contextmenu', stopMenu);

  return {
    get pose() {
      return now;
    },
    setLimits(next) {
      limits = next;
    },
    flyTo(pose, duration = 900) {
      const own = ++flight;
      const from = goal;
      const to = { ...from, ...pose };
      // The short way around.
      const turn = from.turn + ((((to.turn - from.turn) % 360) + 540) % 360) - 180;
      return motion.play(
        (value) => {
          if (own !== flight) return;
          const at = (a: number, b: number) => a + (b - a) * value;
          goal = {
            x: at(from.x, to.x),
            y: at(from.y, to.y),
            z: at(from.z, to.z),
            turn: at(from.turn, turn),
            tilt: at(from.tilt, to.tilt),
            distance: at(from.distance, to.distance),
          };
        },
        { duration, easing: easeInOut },
      );
    },
    stop() {
      removeStep();
      canvas.removeEventListener('pointerdown', handleDown);
      canvas.removeEventListener('pointermove', handleMove);
      canvas.removeEventListener('pointerup', handleUp);
      canvas.removeEventListener('pointercancel', handleUp);
      canvas.removeEventListener('pointerleave', handleLeave);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('keydown', handleKey);
      canvas.removeEventListener('keyup', handleKey);
      canvas.removeEventListener('blur', forget);
      canvas.removeEventListener('contextmenu', stopMenu);
    },
  };
}
