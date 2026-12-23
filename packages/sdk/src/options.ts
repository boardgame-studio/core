import { z } from 'zod';

/** The options schema for a game that has no options. */
export const noOptions = z.strictObject({});

export type NoOptions = z.infer<typeof noOptions>;

/**
 * The options of a game as JSON Schema, for a host that shows a form for them, or `null` when the
 * schema has no equivalent.
 */
export function describeOptions(schema: z.ZodType): Record<string, unknown> | null {
  try {
    // A function in the schema cannot be sent to another page, so only plain JSON stays.
    const json = JSON.stringify(z.toJSONSchema(schema, { io: 'input' }));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}
