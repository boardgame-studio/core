import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeOf, chooseVersion, nextVersion } from '../src/build/choose-version.js';
import { run } from '../src/run.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

afterEach(() => {
  vi.restoreAllMocks();
});

/** A game with this text for its version in `game.json`, such as `"version": "0.3.0",`. */
function gameWith(version: string) {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  const file = path.join(folder, 'game.json');
  const text = `{
  "manifestVersion": 4,
  "id": "tic-tac-toe",${version}
  "name": "Tic-tac-toe",   "description": "Three in a \\"version\\": row.",
  "platform": "^0.1.0-next.1"
}
`;
  writeFileSync(file, text);
  return { folder, text, read: () => readFileSync(file, 'utf8') };
}
const answers = (...list: string[]) => vi.fn(() => Promise.resolve(list.shift() ?? ''));

describe('the version of a build', () => {
  it('goes up by the kind of change', () => {
    expect(nextVersion('1.2.3', 'patch')).toBe('1.2.4');
    expect(nextVersion('1.2.3', 'minor')).toBe('1.3.0');
    expect(nextVersion('1.9.9', 'major')).toBe('2.0.0');
    expect(nextVersion('1.2.3', 'keep')).toBe('1.2.3');
    expect(nextVersion(undefined, 'minor')).toBe('0.1.0');
    expect(nextVersion(undefined, 'keep')).toBeUndefined();
  });

  it('takes one option at most', () => {
    expect(changeOf({ patch: false, minor: true })).toBe('minor');
    expect(changeOf({ patch: false })).toBeNull();
    expect(() => changeOf({ patch: true, keep: true })).toThrow(/Choose one of --patch/);
  });

  it('is asked for, and only it changes in game.json', async () => {
    const { folder, text, read } = gameWith('\n  "version": "0.3.0",');
    const ask = answers('five', '2');
    const { text: said, undo } = await chooseVersion(folder, null, ask);
    expect(ask).toHaveBeenNthCalledWith(1, expect.stringMatching(/is 0\.3\.0\..*\n.*0\.3\.1/));
    expect(ask).toHaveBeenNthCalledWith(2, expect.stringContaining('not one of them'));
    expect(said).toBe('Version 0.4.0, in game.json. It was 0.3.0.');
    expect(read()).toBe(text.replace('0.3.0', '0.4.0'));
    undo();
    expect(read()).toBe(text);
    await chooseVersion(folder, null, answers('Major'));
    expect(read()).toBe(text.replace('0.3.0', '1.0.0'));
  });

  it('gets a line of its own in a game without one', async () => {
    const { folder, text, read } = gameWith('');
    await chooseVersion(folder, 'minor', null);
    expect(read()).toBe(
      text.replace('"id": "tic-tac-toe",', '"id": "tic-tac-toe",\n  "version": "0.1.0",'),
    );
  });

  it('stays on Enter, with --keep and without a terminal', async () => {
    const { folder, text, read } = gameWith('\n  "version": "0.3.0",');
    const ask = answers('');
    expect((await chooseVersion(folder, null, ask)).text).toBeNull();
    expect((await chooseVersion(folder, 'keep', ask)).text).toBeNull();
    expect((await chooseVersion(folder, null, null)).text).toBeNull();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(read()).toBe(text);
  });

  it('stays when an edit came in between, and when the build fails', async () => {
    const { folder, text, read } = gameWith('\n  "version": "0.3.0",');
    const { undo } = await chooseVersion(folder, 'patch', null);
    const edited = read().replace('"name": "Tic-tac-toe"', '"name": "Noughts"');
    writeFileSync(path.join(folder, 'game.json'), edited);
    undo();
    expect(read()).toBe(edited);

    writeFileSync(path.join(folder, 'game.json'), text);
    writeFileSync(path.join(folder, 'core/src/rules/index.ts'), 'export default 5;');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(run(['build', folder, '--major'])).rejects.toThrow(/default export/);
    expect(read()).toBe(text);
  });
});
