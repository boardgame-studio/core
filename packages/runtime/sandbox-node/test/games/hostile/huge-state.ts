import { marks, variant } from './base.js';

export default variant({
  setup: (context: Parameters<typeof marks.setup>[0]) => ({
    ...marks.setup(context),
    padding: 'x'.repeat(6 * 1024 * 1024),
  }),
});
