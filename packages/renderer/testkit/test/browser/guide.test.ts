import game from '@boardgame-studio/core-test-games/marks';
import { createTestMatch, getPlayerUpdates } from '@boardgame-studio/core-testkit';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import guide from '../../../../../docs/CLIENTS.md?raw';
import code from './guide-client.ts?raw';
import renderer from './guide-client.js';
import { checkRenderer, startRenderer } from '../../src/index.js';

const NAMES = { ana: 'Ana', boris: 'Boris' };
const newMatch = () => createTestMatch(game, { players: ['ana', 'boris'], seed: 'guide' });

describe('the Tic-tac-toe client of docs/CLIENTS.md', () => {
  it('is on the page as it is here', () => {
    const shown = /```ts client\/dom\/src\/index\.ts\n([\s\S]*?)```/.exec(guide)?.[1];
    expect(shown).toBe(
      code.replace('@boardgame-studio/core-test-games/marks', 'tic-tac-toe/rules'),
    );
  });

  it('passes the checks of the protocol with a saved match', async () => {
    const match = newMatch();
    for (const cell of [4, 0, 8, 2, 1, 7, 6, 5, 3]) {
      const [playerId = 'ana'] = match.session.activePlayers;
      if (match.session.result === null) match.send(playerId, { type: 'PLACE_MARK', cell });
    }
    await checkRenderer(
      renderer,
      getPlayerUpdates(game, match.session.save(), 'ana', { names: NAMES }),
    );
  });

  it('plays a whole match with clicks', async () => {
    const match = newMatch();
    const harness = await startRenderer(renderer, { label: 'Tic-tac-toe' });
    onTestFinished(() => harness.stop());
    const status = () => harness.element.querySelector('[role="status"]')?.textContent;
    const update = async (playerId: string) => {
      await harness.update({
        playerId,
        view: match.view(playerId),
        actions: match.session.getAvailableActions(playerId),
        activePlayers: match.session.activePlayers,
        result: match.session.result,
        names: NAMES,
      });
    };
    for (const cell of [4, 0, 2, 1, 6]) {
      const [playerId = 'ana'] = match.session.activePlayers;
      await update(playerId);
      // The client draws an update at once, before it reports it as shown.
      expect(status()).toMatch(/^Your turn\. You play [XO]\.$/);
      const sent = harness.nextCommand();
      await page.getByRole('button', { name: `Cell ${String(cell + 1)}: free` }).click();
      match.send(playerId, await sent);
    }
    await update('ana');
    expect(match.session.result).not.toBeNull();
    expect(status()).toBe('You win!');
    expect(harness.illegalCommands).toEqual([]);
  });
});
