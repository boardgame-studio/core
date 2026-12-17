import type { GameInfo } from '@boardgame-studio/studio-protocol';

/** One option that a simple input can show. */
export type OptionField = { readonly name: string; readonly description: string | null } & (
  | {
      readonly kind: 'number';
      readonly isInteger: boolean;
      readonly min?: number;
      readonly max?: number;
    }
  | { readonly kind: 'text' }
  | { readonly kind: 'switch' }
  | { readonly kind: 'choice'; readonly choices: readonly string[] }
);

export interface OptionForm {
  /** The options of a new match. */
  readonly defaults: Readonly<Record<string, unknown>>;
  /** `null` when the options need an editor for JSON. */
  readonly fields: readonly OptionField[] | null;
}

/** Turns the JSON Schema of the options into a form. */
export function createOptionForm(schema: GameInfo['optionsSchema']): OptionForm {
  const properties = schema?.type === 'object' ? (schema.properties ?? {}) : null;
  if (!isRecord(properties)) return { defaults: {}, fields: null };
  const entries = Object.entries(properties);
  const defaults = Object.fromEntries(
    entries.flatMap(([name, property]) =>
      isRecord(property) && 'default' in property ? [[name, property.default]] : [],
    ),
  );
  const fields = entries.map(([name, property]) => createField(name, property));
  return { defaults, fields: fields.every((field) => field !== null) ? fields : null };
}

function createField(name: string, property: unknown): OptionField | null {
  if (!isRecord(property)) return null;
  const { type, minimum, maximum } = property;
  const description = typeof property.description === 'string' ? property.description : null;
  const choices = property.enum;
  if (Array.isArray(choices)) {
    return choices.every((choice) => typeof choice === 'string')
      ? { name, description, kind: 'choice', choices }
      : null;
  }
  switch (type) {
    case 'integer':
    case 'number':
      return {
        name,
        description,
        kind: 'number',
        isInteger: type === 'integer',
        ...(isUseful(minimum) && { min: minimum }),
        ...(isUseful(maximum) && { max: maximum }),
      };
    case 'boolean':
      return { name, description, kind: 'switch' };
    case 'string':
      return { name, description, kind: 'text' };
    default:
      return null;
  }
}

/** An integer without a limit gets the largest safe number, which says nothing to a person. */
function isUseful(limit: unknown): limit is number {
  return typeof limit === 'number' && Math.abs(limit) < Number.MAX_SAFE_INTEGER;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
