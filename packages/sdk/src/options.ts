import { z } from 'zod';

/** The options schema for a game that has no options. */
export const noOptions = z.strictObject({});

export type NoOptions = z.infer<typeof noOptions>;
