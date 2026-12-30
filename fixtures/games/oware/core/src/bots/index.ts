import { defineBots, type Bot } from '@boardgame-studio/sdk';
import type { Command, View } from '../rules/index.js';

/** Sows the fullest house, which reaches the farthest. */
const greedy: Bot<View, Command> = {
  chooseCommand({ view, actions }) {
    const seedsIn = ({ house }: Command) => view.houses[house] ?? 0;
    const [first, ...others] = actions;
    if (!first) throw new Error('There is nothing to choose from.');
    return others.reduce(
      (best, action) => (seedsIn(action) > seedsIn(best) ? action : best),
      first,
    );
  },
};

export default defineBots([
  {
    id: 'greedy',
    name: 'Greedy',
    description: 'Sows the house with the most seeds.',
    bot: greedy,
  },
]);
