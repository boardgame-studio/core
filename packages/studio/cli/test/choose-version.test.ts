import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextVersionFacts, type VersionFacts } from '../src/build/build-source.js';
import { changeOf, chooseVersion, findBreak, nextVersion } from '../src/build/choose-version.js';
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

  it('is suggested when the build breaks with the one before', async () => {
    const { folder } = gameWith('\n  "version": "1.3.0",');
    const broken = { changes: ['The players changed from 2 to 2–3'], since: '1.3.0' };
    const ask = answers('1');
    const patched = await chooseVersion(folder, null, ask, broken);
    expect(ask).toHaveBeenCalledWith(
      expect.stringMatching(
        /^The players .*\.\n.*with 1\.3\.0(.|\n)*major +2\.0\.0.*<- suggested\n.*keep/,
      ),
    );
    expect(patched.text).toMatch(/^Version 1\.3\.1.*\nNote: .* refuses this build as 1\.3\.1\.$/);
    patched.undo();
    expect((await chooseVersion(folder, 'keep', null, broken)).text).toMatch(/^Note: /);
    expect((await chooseVersion(folder, 'major', null, broken)).text).not.toContain('Note');
    // The version says it now.
    const again = answers('');
    expect((await chooseVersion(folder, null, again, broken)).text).toBeNull();
    expect(again).toHaveBeenCalledWith(expect.not.stringContaining('suggested'));
  });

  it('is compared with a build until it says what changed', () => {
    const build = (version: string, max: number): VersionFacts => ({
      version,
      facts: { players: { min: 2, max }, rulesVersion: 1, optionsSchema: {} },
    });
    const before = build('0.3.0', 2);
    expect(nextVersionFacts(undefined, before)).toBe(before);
    expect(nextVersionFacts(before, undefined)).toBe(before);
    expect(nextVersionFacts(before, build('0.3.1', 3))).toBe(before);
    expect(nextVersionFacts(before, build('0.3.1', 2))).toEqual(build('0.3.1', 2));
    expect(nextVersionFacts(before, build('0.4.0', 3))).toEqual(build('0.4.0', 3));
    expect(findBreak(build('0.3.1', 3).facts, before)).toMatchObject({ since: '0.3.0' });
    expect(findBreak(before.facts, before)).toBeNull();
    expect(findBreak(before.facts, undefined)).toBeNull();
  });

  it('sees what changed in the rules since the build before', { timeout: 60_000 }, async () => {
    const { folder, read } = gameWith('\n  "version": "0.3.0",');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await run(['build', folder]);
    expect(log.mock.calls.flat().join('\n')).not.toContain('Note');
    const rules = path.join(folder, 'core/src/rules/index.ts');
    const text = readFileSync(rules, 'utf8');
    const other = text.replace(/^ {2}version: 1,/m, '  version: 2,');
    expect(other).not.toBe(text);
    writeFileSync(rules, other);
    // Node.js keeps a module that it has loaded, so this build goes to another place.
    await run(['build', folder, '--minor', '--out', path.join(createFolder(), 'a')]);
    expect(log.mock.calls.flat().join('\n')).not.toContain('Note');
    writeFileSync(path.join(folder, 'game.json'), read().replace('0.4.0', '0.3.0'));
    await run(['build', folder, '--patch', '--out', path.join(createFolder(), 'b')]);
    expect(log.mock.calls.flat().join('\n')).toContain(
      'Note: The version of the rules changed from 1 to 2 since 0.3.0.',
    );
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
    // The next build finds no half bundle.
    expect(existsSync(path.join(folder, '.bgs/unfinished-build'))).toBe(false);
    expect(existsSync(path.join(folder, '.bgs/1.0.0'))).toBe(false);
  });
});
