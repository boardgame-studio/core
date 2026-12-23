/** The bots for the tests of simulations. A worker loads this file with Node.js. */
import { type Command } from '@boardgame-studio/core-test-games/marks';
import { defineBots, type PlayerChoice } from '@boardgame-studio/sdk';

const pick = ({ actions: [first] }: PlayerChoice<unknown, Command>) => {
  if (!first) throw new Error('No cell is free.');
  return first;
};
/** Breaks at the second move of the bot, in about one of three matches. */
const sometimes = (chance: PlayerChoice<unknown, Command>, breakIt: () => void) => {
  if (chance.actions.length <= 7 && chance.random.integer(1, 3) === 1) breakIt();
  return pick(chance);
};

export default defineBots([
  { id: 'first', name: 'First', bot: { chooseCommand: pick } },
  {
    id: 'hangs',
    name: 'Hangs',
    bot: {
      chooseCommand: (choice: PlayerChoice<unknown, Command>) =>
        sometimes(choice, () => {
          for (;;);
        }),
    },
  },
  {
    id: 'never-answers',
    name: 'Never answers',
    bot: { chooseCommand: () => new Promise<Command>(() => undefined) },
  },
  {
    id: 'exits',
    name: 'Exits',
    bot: {
      chooseCommand: (choice: PlayerChoice<unknown, Command>) =>
        sometimes(choice, () => process.exit(1)),
    },
  },
  {
    id: 'eats-memory',
    name: 'Eats memory',
    bot: {
      chooseCommand: () => {
        const all: number[][] = [];
        for (;;) all.push(Array.from({ length: 100_000 }, (_item, index) => index + all.length));
      },
    },
  },
]);
