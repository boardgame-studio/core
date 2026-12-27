import { readdirSync } from 'node:fs';
import path from 'node:path';
import type { EffectInput } from '@boardgame-studio/plugin-sound/audio';
import { expect, it } from 'vitest';
import { cards, chips, dice, moments, pieces } from '../src/audio/index.js';

it('uses each of its files, and names no other', () => {
  const effects: EffectInput[] = [cards, chips, dice, moments, pieces].flatMap((group) =>
    Object.values(group),
  );
  const used = effects.flatMap((effect) =>
    typeof effect === 'object' && 'files' in effect ? effect.files : [],
  );
  const files = readdirSync(path.join(import.meta.dirname, '../assets'));
  expect(used.toSorted()).toEqual(
    files.map((file) => `tabletop-sounds:${path.parse(file).name}`).toSorted(),
  );
});
