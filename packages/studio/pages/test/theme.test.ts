import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.resolve(import.meta.dirname, '../src');
const theme = readFileSync(path.join(src, 'theme.css'), 'utf8');
const colors = new Map(
  [...theme.matchAll(/--([\w-]+): (#[\da-f]{6});/g)].map(
    ([, name = '', value = '']) => [name, value] as const,
  ),
);
const color = (name: string): Rgb => {
  const value = colors.get(name);
  if (value === undefined) throw new Error(`The theme has no color ${name}.`);
  return [1, 3, 5].map((at) => {
    const part = Number.parseInt(value.slice(at, at + 2), 16) / 255;
    return part <= 0.040_45 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
};

/** Linear light, from 0 to 1. */
type Rgb = [number, number, number];
type Matrix = readonly [Rgb, Rgb, Rgb];
const multiply = (matrix: Matrix, [r, g, b]: Rgb): Rgb =>
  matrix.map((row) => row[0] * r + row[1] * g + row[2] * b) as Rgb;

/** The contrast of WCAG. */
function contrast(one: string, other: string): number {
  const [light = 0, dark = 0] = [one, other]
    .map(
      (name) =>
        multiply(
          [
            [0.2126, 0.7152, 0.0722],
            [0, 0, 0],
            [0, 0, 0],
          ],
          color(name),
        )[0],
    )
    .sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** How people without one kind of cone see a color (Machado and others, 2009). */
const EYES: Readonly<Record<string, Matrix>> = {
  usual: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  'without red': [
    [0.152_286, 1.052_583, -0.204_868],
    [0.114_503, 0.786_281, 0.099_216],
    [-0.003_882, -0.048_116, 1.051_998],
  ],
  'without green': [
    [0.367_322, 0.860_646, -0.227_968],
    [0.280_085, 0.672_501, 0.047_413],
    [-0.011_82, 0.042_94, 0.968_881],
  ],
  'without blue': [
    [1.255_528, -0.076_749, -0.178_779],
    [-0.078_411, 0.930_809, 0.147_602],
    [0.004_733, 0.691_367, 0.303_9],
  ],
};

/** OKLab, where the same distance looks about the same everywhere. */
function toLab(rgb: Rgb): Rgb {
  const cones = multiply(
    [
      [0.412_221, 0.536_333, 0.051_446],
      [0.211_903, 0.680_7, 0.107_397],
      [0.088_302, 0.281_719, 0.629_979],
    ],
    rgb.map((part) => Math.min(1, Math.max(0, part))) as Rgb,
  ).map(Math.cbrt) as Rgb;
  return multiply(
    [
      [0.210_454, 0.793_618, -0.004_072],
      [1.977_998, -2.428_592, 0.450_594],
      [0.025_904, 0.782_772, -0.808_676],
    ],
    cones,
  );
}

const PURPOSES = ['make', 'play', 'test', 'learn', 'ai', 'share'];

describe('the theme', () => {
  it.each(['ink', 'quiet', 'bad-ink', ...PURPOSES.map((name) => `${name}-ink`)])(
    'has a readable %s on every background',
    (name) => {
      for (const background of ['page', 'surface', 'raised']) {
        expect(contrast(name, background), background).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each([...PURPOSES, 'bad'])('has a readable text on %s', (name) => {
    expect(contrast('on-fill', name)).toBeGreaterThanOrEqual(4.5);
  });

  it('has a border of inputs that can be seen', () => {
    for (const background of ['page', 'surface']) {
      expect(contrast('edge', background), background).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(Object.entries(EYES))('has purposes that differ for eyes: %s', (_, eyes) => {
    const seen = PURPOSES.map((name) => ({ name, lab: toLab(multiply(eyes, color(name))) }));
    for (const [index, one] of seen.entries()) {
      for (const other of seen.slice(index + 1)) {
        const distance = Math.hypot(...one.lab.map((part, at) => part - (other.lab[at] ?? 0)));
        expect(distance, `${one.name} and ${other.name}`).toBeGreaterThan(0.07);
      }
    }
  });

  it('is the only place that writes a color', () => {
    const files = globSync('**/*.{css,ts,tsx}', { cwd: src }).filter(
      (file) => file !== 'theme.css',
    );
    const found = files.flatMap((file) =>
      [
        ...readFileSync(path.join(src, file), 'utf8').matchAll(
          /#(?:[\da-f]{6}|[\da-f]{3})\b(?!')|\b(?:rgba?|hsla?|oklch)\([^)]*\)/gi,
        ),
      ].map(([value]) => `${file}: ${value}`),
    );
    expect(found).toEqual([]);
  });

  it('defines every color that the style uses', () => {
    const style = readFileSync(path.join(src, 'style.css'), 'utf8');
    const defined = new Set(
      [...`${theme}${style}`.matchAll(/(--[\w-]+):/g)].map(([, name]) => name),
    );
    const used = [...style.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name);
    expect(used.filter((name) => !defined.has(name) && !name?.startsWith('--radix-'))).toEqual([]);
  });
});
