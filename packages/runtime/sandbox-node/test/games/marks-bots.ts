import { defineBots } from '@boardgame-studio/sdk';
import { randomBot } from './marks-rules.js';

export default defineBots([
  { id: 'random', name: 'Random', description: 'Plays any legal move.', bot: randomBot },
]);
