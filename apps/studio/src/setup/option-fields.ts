import type { GameInfo } from '@boardgame-studio/studio-protocol';

/** One choice of a list, with the name that a person reads. */
export interface OptionChoice {
  readonly value: string;
  readonly label: string;
}

/** One option that a simple input can show. */
export type OptionField = {
  readonly name: string;
  /** The `title` of the schema, or else the name. */
  readonly label: string;
  readonly description: string | null;
} & (
  | {
      readonly kind: 'number';
      readonly isInteger: boolean;
      readonly min?: number;
      readonly max?: number;
    }
  | { readonly kind: 'text' }
  | { readonly kind: 'switch' }
  | { readonly kind: 'choice'; readonly choices: readonly OptionChoice[] }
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
  const label = typeof property.title === 'string' ? property.title : name;
  const common = { name, label, description };
  const choices = findChoices(property);
  if (choices !== undefined) {
    return choices === null ? null : { ...common, kind: 'choice', choices };
  }
  switch (type) {
    case 'integer':
    case 'number':
      return {
        ...common,
        kind: 'number',
        isInteger: type === 'integer',
        ...(isUseful(minimum) && { min: minimum }),
        ...(isUseful(maximum) && { max: maximum }),
      };
    case 'boolean':
      return { ...common, kind: 'switch' };
    case 'string':
      return { ...common, kind: 'text' };
    default:
      return null;
  }
}

/**
 * Finds the choices of a list: an `enum` of texts, or `oneOf` or `anyOf` with a `const` text and a
 * `title` each, which Zod makes from a union of literals with a title. Returns `undefined` for an
 * option that is not a list, and `null` for a list that a select cannot show.
 */
function findChoices(property: Record<string, unknown>): OptionChoice[] | null | undefined {
  const { enum: values } = property;
  if (Array.isArray(values)) {
    return values.every((value) => typeof value === 'string')
      ? values.map((value) => ({ value, label: value }))
      : null;
  }
  const variants = property.oneOf ?? property.anyOf;
  if (!Array.isArray(variants)) return undefined;
  const choices = variants.map((variant): OptionChoice | null => {
    if (!isRecord(variant) || typeof variant.const !== 'string') return null;
    return {
      value: variant.const,
      label: typeof variant.title === 'string' ? variant.title : variant.const,
    };
  });
  return choices.every((choice) => choice !== null) ? choices : null;
}

/** An integer without a limit gets the largest safe number, which says nothing to a person. */
function isUseful(limit: unknown): limit is number {
  return typeof limit === 'number' && Math.abs(limit) < Number.MAX_SAFE_INTEGER;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
