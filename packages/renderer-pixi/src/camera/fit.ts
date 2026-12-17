import type { CameraModel, Size } from '@boardgame-studio/presentation-contract';

/** Where the world is on the screen: first scaled, and then moved. */
export interface CameraView {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/** Shows all of `bounds`, as large as possible, in the middle of the free part of the screen. */
export function fitCamera({ bounds, insets = {} }: CameraModel, screen: Size): CameraView {
  const { top = 0, right = 0, bottom = 0, left = 0 } = insets;
  // On a very small screen, the insets can leave no room.
  const width = Math.max(screen.width - left - right, 1);
  const height = Math.max(screen.height - top - bottom, 1);
  const scale = Math.min(width / bounds.width, height / bounds.height);
  return {
    scale,
    x: left + width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: top + height / 2 - (bounds.y + bounds.height / 2) * scale,
  };
}
