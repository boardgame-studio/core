import { marks, variant } from './base.js';

/** The players of the match before, kept in a module global. */
let previous: readonly string[] = [];

export default variant({
  setup: (context: Parameters<typeof marks.setup>[0]) => {
    const seen = previous;
    previous = context.players;
    return { ...marks.setup(context), seen };
  },
});
