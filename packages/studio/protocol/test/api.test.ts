import { describe, expect, it } from 'vitest';
import { saveNameSchema } from '../src/index.js';

describe('saveNameSchema', () => {
  it.each(['Win', 'Two moves before the end', 'igra čekića (2)', '2026-12-17', 'a'])(
    'accepts "%s"',
    (name) => {
      expect(saveNameSchema.safeParse(name).success).toBe(true);
    },
  );

  it.each(['', '.', '..', '../x', 'a/b', 'a\\b', '.hidden', 'a ', ' a', 'a.', 'CON', 'a\0', 'x:y'])(
    'refuses "%s"',
    (name) => {
      expect(saveNameSchema.safeParse(name).success).toBe(false);
    },
  );
});
