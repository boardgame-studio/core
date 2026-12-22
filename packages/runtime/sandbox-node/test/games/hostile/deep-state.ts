import { marks, variant } from './base.js';

export default variant({
  setup: (context: Parameters<typeof marks.setup>[0]) => {
    let deep: unknown = 'bottom';
    for (let level = 0; level < 200; level++) deep = { deep };
    return { ...marks.setup(context), deep };
  },
});
