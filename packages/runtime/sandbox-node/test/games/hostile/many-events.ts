import { marks, variant } from './base.js';

type Args = Parameters<typeof marks.transition>;

export default variant({
  transition: (...args: Args) => {
    const result = marks.transition(...args);
    if (!result.ok) return result;
    const [event] = result.events;
    return { ...result, events: Array.from({ length: 5_000 }, () => event) };
  },
});
