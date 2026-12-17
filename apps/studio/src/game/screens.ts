export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The screens that the preview can show. `null` fills the window. */
export const SCREENS: Readonly<Record<string, Size | null>> = {
  'Whole window': null,
  'Phone, upright': { width: 390, height: 844 },
  'Phone, sideways': { width: 844, height: 390 },
  'Small phone, upright': { width: 320, height: 568 },
  'Tablet, upright': { width: 768, height: 1024 },
};

export const DEFAULT_SCREEN = 'Whole window';

/** How much smaller a screen must appear to fit into the available space. */
export function getScale(screen: Size, space: Size): number {
  return Math.min(1, space.width / screen.width, space.height / screen.height);
}
