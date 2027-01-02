import { parseManifest } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import manifest from './example-game.json' with { type: 'json' };
import { guideSample, piece } from './pieces.js';

it('shows a valid game.json of the newest format', () => {
  expect(manifest.manifestVersion).toBe(4);
  expect(parseManifest(manifest)).toMatchObject({ ok: true });
});

describe('parts of real files', () => {
  const source = 'const a = 1;\n\n  function b() {\n    return a;\n  }\n\nconst c = 2;\n';

  it('takes the lines between two others, without their indent', () => {
    expect(piece(source, '  function b', 'const c')).toBe('function b() {\n  return a;\n}');
    expect(piece(source, 'const c')).toBe('const c = 2;');
  });

  it('fails when a line is gone', () => {
    expect(() => piece(source, 'const d')).toThrow('"const d"');
    expect(() => piece(source, 'const c', 'const a')).toThrow('"const a"');
  });

  it('finds the sample of a guide', () => {
    const guide = 'Text\n\n```js\none();\n```\n\n```ts\ntwo();\n```\n';
    expect(guideSample(guide, 'two')).toBe('two();');
    expect(() => guideSample(guide, 'three')).toThrow('"three"');
  });
});
