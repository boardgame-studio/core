import { describe, expect, it } from 'vitest';
import { createOptionForm } from '../src/index.js';

describe('createOptionForm', () => {
  it('finds a simple input for each option', () => {
    const { defaults, fields } = createOptionForm({
      type: 'object',
      properties: {
        target: { type: 'integer', minimum: 1, maximum: 9007199254740991, default: 100 },
        isFast: { type: 'boolean', default: false, description: 'Skips the bids.' },
        mode: { type: 'string', enum: ['short', 'long'] },
        board: {
          title: 'Board',
          oneOf: [
            { type: 'string', const: 'park', title: 'City park' },
            { type: 'string', const: 'attic' },
          ],
        },
      },
    });
    expect(defaults).toEqual({ target: 100, isFast: false });
    const common = { description: null };
    expect(fields).toEqual([
      { name: 'target', label: 'target', ...common, kind: 'number', isInteger: true, min: 1 },
      { name: 'isFast', label: 'isFast', description: 'Skips the bids.', kind: 'switch' },
      {
        name: 'mode',
        label: 'mode',
        ...common,
        kind: 'choice',
        choices: [
          { value: 'short', label: 'short' },
          { value: 'long', label: 'long' },
        ],
      },
      {
        name: 'board',
        label: 'Board',
        ...common,
        kind: 'choice',
        choices: [
          { value: 'park', label: 'City park' },
          { value: 'attic', label: 'attic' },
        ],
      },
    ]);
  });

  it('needs JSON for a list of values that are not texts', () => {
    const properties = { size: { oneOf: [{ const: 1 }, { const: 2 }] } };
    expect(createOptionForm({ type: 'object', properties }).fields).toBeNull();
  });

  it('has no inputs for a game without options', () => {
    expect(createOptionForm({ type: 'object', properties: {} })).toEqual({
      defaults: {},
      fields: [],
    });
  });

  it('needs JSON for anything else', () => {
    expect(createOptionForm(null).fields).toBeNull();
    const properties = { board: { type: 'array', default: [1] } };
    expect(createOptionForm({ type: 'object', properties })).toEqual({
      defaults: { board: [1] },
      fields: null,
    });
  });
});
