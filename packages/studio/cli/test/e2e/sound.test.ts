import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { copyGame, createFolder } from '../../../project/test/game-folder.js';
import { edit, startMatch, startStudio, useBrowser } from './studio.js';

const open = useBrowser();

/** A tenth of a second of noise as a WAV file. */
function createNoise(): Buffer {
  const samples = Buffer.alloc(1600);
  for (let at = 0; at < samples.length; at += 2) samples.writeInt16LE((at * 7919) % 20000, at);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16_000, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}

it('plays the sounds of a game, and turns them off for all games', async () => {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  const manifest = path.join(folder, 'game.json');
  const json = JSON.parse(readFileSync(manifest, 'utf8')) as object;
  writeFileSync(manifest, JSON.stringify({ ...json, assets: 'assets' }));
  mkdirSync(path.join(folder, 'assets'));
  writeFileSync(path.join(folder, 'assets/tap.wav'), createNoise());
  const client = path.join(folder, 'client/dom/src/index.ts');
  // The page counts the sounds that really start.
  edit(
    client,
    `import { createBoard } from './board.js';`,
    `import { createBoard } from './board.js';
import { createSound } from '@boardgame-studio/plugin-sound/audio';
const { start } = AudioBufferSourceNode.prototype;
AudioBufferSourceNode.prototype.start = function (...input) {
  const { dataset } = document.body;
  dataset.sounds = String(Number(dataset.sounds ?? 0) + 1);
  start.apply(this, input);
};`,
  );
  edit(
    client,
    '    const remove = session',
    `    const sound = createSound(host, { effects: { MARK_PLACED: 'tap' } });
    sound.follow(session);
    const remove = session`,
  );
  edit(client, '        remove();', '        remove();\n        sound.stop();');

  const studio = await open(await startStudio(folder));
  const { page, game } = studio;
  await page.getByText('Against yourself').click();
  await startMatch(studio);
  const speaker = page.getByRole('button', { name: /Turn the sound/ });
  await speaker.and(page.getByRole('button', { name: 'Turn the sound off' })).waitFor();
  const body = game.locator('body');
  const place = async (cell: number) => {
    const button = game.locator(`[data-cell="${String(cell)}"]`);
    // Chrome can give the first click to the form that has just closed, and a key before the turn
    // has changed does nothing. On a taken cell, it does nothing either.
    await expect
      .poll(async () => {
        await button.press('Enter');
        return button.getAttribute('aria-label');
      })
      .not.toContain('empty');
  };
  await place(0);
  await expect.poll(() => body.getAttribute('data-sounds')).toBe('1');
  await speaker.click();
  await place(1);
  expect(await body.getAttribute('data-sounds')).toBe('1');
  // It is still off in the next match, after the page has loaded again.
  await page.reload();
  await page.getByText('Against yourself').click();
  await startMatch(studio);
  await page.getByRole('button', { name: 'Turn the sound on' }).click();
  await place(0);
  await expect.poll(() => body.getAttribute('data-sounds')).toBe('1');
});
