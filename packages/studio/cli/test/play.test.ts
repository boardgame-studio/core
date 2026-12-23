import { PassThrough, Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { playGame } from '../src/play/play-game.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

/** An output that keeps what was written. */
function createOutput(): Writable & { readonly text: () => string } {
  let text = '';
  const output = new Writable({
    write(chunk: Buffer, _encoding, done) {
      text += chunk.toString();
      done();
    },
  });
  return Object.assign(output, { text: () => text });
}

describe('bgs play', () => {
  it('plays a whole match in the terminal against the computer', { timeout: 30_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const input = new PassThrough();
    const output = createOutput();
    // The client asks again for a taken cell, so the cells in order always finish the match.
    input.write('1\n2\n3\n4\n5\n6\n7\n8\n9\n');
    await playGame(folder, { input, output, seed: 'play', botDelay: 0 });
    expect(output.text()).toContain('Tic-tac-toe, against the computer. Seed: play');
    expect(output.text()).toContain('Your turn. You play X.');
    expect(output.text()).toMatch(/(You win!|Computer wins\.|A draw\.)\n$/);
  });

  it('stops when the input ends', { timeout: 30_000 }, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const input = new PassThrough();
    const output = createOutput();
    input.end('5\n');
    await playGame(folder, { input, output, seed: 'play', botDelay: 0 });
    expect(output.text()).toContain(' 4 | X | 6');
    expect(output.text()).not.toMatch(/win|draw/i);
  });

  it('says so when a game has no client for the terminal', async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    await expect(
      playGame(folder, { input: new PassThrough(), output: createOutput() }),
    ).rejects.toThrow(
      'Oware has no client for the terminal. Write one in client/terminal, or add one to "clients" in game.json with "kind": "terminal".',
    );
  });

  it('names the clients for the terminal when the chosen one does not exist', async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    await expect(
      playGame(folder, { client: 'Curses', input: new PassThrough(), output: createOutput() }),
    ).rejects.toThrow(
      'Tic-tac-toe has no client "Curses" for the terminal. Choose one of: Terminal.',
    );
  });
});
