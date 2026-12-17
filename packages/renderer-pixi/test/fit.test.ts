import { describe, expect, it } from 'vitest';
import { fitCamera } from '../src/camera/fit.js';

describe('fitCamera', () => {
  const bounds = { x: -100, y: 50, width: 200, height: 100 };

  it('uses the shorter side of the screen', () => {
    expect(fitCamera({ bounds }, { width: 400, height: 400 })).toEqual({ scale: 2, x: 200, y: 0 });
    expect(fitCamera({ bounds }, { width: 800, height: 100 })).toEqual({
      scale: 1,
      x: 400,
      y: -50,
    });
  });

  it('leaves the insets free', () => {
    const insets = { top: 100, left: 200 };
    const view = fitCamera({ bounds, insets }, { width: 400, height: 400 });
    expect(view).toEqual({ scale: 1, x: 300, y: 150 });
  });

  it('keeps a positive scale without any room', () => {
    const view = fitCamera({ bounds, insets: { left: 500 } }, { width: 400, height: 400 });
    expect(view.scale).toBeGreaterThan(0);
  });
});
