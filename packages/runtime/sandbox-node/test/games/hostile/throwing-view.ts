import { variant } from './base.js';

export default variant({
  getPlayerView: () => {
    throw new Error('No view today.');
  },
});
