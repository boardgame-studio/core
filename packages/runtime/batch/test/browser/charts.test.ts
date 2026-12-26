import { expect, it } from 'vitest';
import { drawChart, type ChartSpec } from '../../src/index.js';

/** Text of a game that would run or add something, if a page took it as it is. */
const EVIL = [
  `<img src=x onerror=alert(1)>`,
  `"><svg onload=alert(1)>`,
  `' onpointermove='alert(1)' x='`,
  `" onfocus="alert(1)" autofocus x="`,
  `</title></text></svg><script>alert(1)</script>`,
  `<a href="javascript:alert(1)">x</a>`,
  `]]><foreignObject><iframe srcdoc="x">`,
];

/** Every type of chart, with this text wherever a text can be. */
const specsWith = (evil: string): { [Type in ChartSpec['type']]: ChartSpec & { type: Type } } => ({
  bars: {
    type: 'bars',
    rows: [{ label: evil, share: 0.5, range: [0.4, 0.6], detail: evil }],
    even: 0.5,
    head: [evil, evil, evil],
  },
  histogram: { type: 'histogram', unit: evil, start: 1, step: 1, bins: [1, 3, 2], median: 2 },
  spread: {
    type: 'spread',
    rows: [{ label: evil, mean: 4, min: 1, p5: 2, p25: 3, median: 4, p75: 5, p95: 6, max: 7 }],
  },
  lines: {
    type: 'lines',
    series: [
      {
        name: evil,
        values: [1, null, 2],
        band: [
          [0, 1, 1],
          [2, 2, 3],
        ],
      },
      { name: evil, values: [2, 3, 4] },
    ],
    points: [evil, evil, evil],
    reference: { name: evil, value: 1 },
    matches: [1, 2, 3],
    axis: evil,
  },
  stacked: {
    type: 'stacked',
    series: [
      { name: evil, counts: [1, 2] },
      { name: evil, counts: [2, 1] },
    ],
    columns: [evil, evil],
    axis: evil,
  },
  pairs: { type: 'pairs', names: [evil, evil], rows: [{ label: evil, a: 0.2, b: 0.6 }] },
  grid: {
    type: 'grid',
    columns: [evil],
    rows: [{ label: evil, cells: [{ share: 0.5, detail: evil }] }],
  },
  table: { type: 'table', head: [evil], rows: [[evil]] },
});

const ELEMENTS = ['circle', 'g', 'line', 'path', 'rect', 'svg', 'text'];

it.each(EVIL)('shows %s in every chart as text', (evil) => {
  for (const spec of Object.values(specsWith(evil))) {
    const { svg } = drawChart(evil, spec);
    if (svg === null) {
      expect(spec.type).toBe('table');
      continue;
    }
    // As the pages of the Studio and of the platform do it.
    const place = document.createElement('div');
    place.innerHTML = svg;
    expect(place.children).toHaveLength(1);
    const all = [...place.querySelectorAll('*')];
    expect(ELEMENTS).toEqual(expect.arrayContaining(all.map(({ localName }) => localName)));
    const attributes = all.flatMap((element) => element.getAttributeNames());
    expect(attributes.filter((name) => /^on|href|src|style|autofocus/i.test(name))).toEqual([]);
    expect(place.firstElementChild?.getAttribute('aria-label')).toBe(evil);
    const tips = [...place.querySelectorAll<SVGElement>('[data-tip]')];
    expect(tips.some(({ dataset }) => dataset.tip?.includes(evil))).toBe(true);
  }
});
