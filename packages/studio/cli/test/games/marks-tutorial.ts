import game from '@boardgame-studio/core-test-games/marks';
import { defineTutorial } from '@boardgame-studio/sdk';

const place = (cell: number) => ({ type: 'PLACE_MARK' as const, cell });

/** The tutorial of Tic-tac-toe in the tests. Player 1 wins in the top row. */
export default defineTutorial(game, {
  steps: [
    { title: 'A corner', text: 'Take the corner.', allow: ({ cell }) => cell === 0 },
    { title: 'Its neighbor', text: 'Go on in the row.', allow: ({ cell }) => cell === 1 },
    { title: 'Three in a row', text: 'Win the match.', allow: ({ cell }) => cell === 2 },
  ],
  others: ({ step }) => place(step === 2 ? 3 : 4),
  end: { title: 'You can play now', text: 'Three in a row win.' },
});
