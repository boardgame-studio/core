import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSimulationProgress } from '@boardgame-studio/studio-protocol';
import { run } from '../src/run.js';
import { describeBuild } from '../src/simulate/describe-build.js';
import { describeProgress, describeReport, simulateGame } from '../src/simulate/simulate-game.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

const TIMEOUT = { timeout: 60_000 };

describe('bgs simulate', () => {
  let folder: string;
  beforeEach(() => {
    folder = createFolder();
    copyGame('tic-tac-toe', folder);
  });
  afterEach(() => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it('plays the matches, and keeps a report and its page', TIMEOUT, async () => {
    const progress = vi.fn();
    const { report, files } = await simulateGame(folder, {
      matches: 40,
      seed: 'cli',
      name: 'first',
      workers: 2,
      page: true,
      progress,
    });
    expect(report).toMatchObject({
      game: { id: 'tic-tac-toe', contentHash: expect.stringMatching(/^sha256-/) as string },
      experiment: { seed: 'cli', matches: 40, bots: ['Random', 'Random'], rotateSeats: true },
      summary: { matches: 40, endings: { failed: 0 } },
    });
    const all = { matches: 40, failed: 0 };
    expect(progress).toHaveBeenNthCalledWith(1, { ...all, done: 0, left: null, threads: [0, 0] });
    expect(progress).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...all, done: 40, left: 0 }),
    );
    expect(files.data).toBe(path.join(folder, '.bgs/0.0.0/simulations/first.json'));
    expect(files.page).toBe(path.join(folder, '.bgs/0.0.0/simulations/first.html'));
    expect(readFileSync(String(files.page), 'utf8')).toContain('Wins by seat');
    expect(describeReport(report)).toMatch(
      /^40 matches in \d+ seconds?\nWins by seat, with the range of the real rate:\n {2}Seat 1 +\d+%/,
    );

    const lines: string[] = [];
    const again = await simulateGame(folder, { again: 'first', log: (line) => lines.push(line) });
    expect(lines.at(-1)).toBe('Every match went as before.');
    expect(again.files.page).toBeNull();
    expect(again.report.matches).toEqual(report.matches);
  });

  it('plays a build that is there, whatever the files are now', TIMEOUT, async () => {
    const options = { matches: 5, seed: 'cli', workers: 1 };
    const first = await simulateGame(folder, { ...options, name: 'first' });
    writeFileSync(path.join(folder, 'core/src/rules/index.ts'), 'This is no code.');
    const lines: string[] = [];
    const { report, files } = await simulateGame(folder, {
      ...options,
      build: '0.0.0',
      name: 'second',
      log: (line) => lines.push(line),
    });
    expect(report.matches).toEqual(first.report.matches);
    expect(report.game).toMatchObject({
      contentHash: first.report.game.contentHash,
      commit: null,
      hasChanges: null,
    });
    expect(files.data).toBe(path.join(folder, '.bgs/0.0.0/simulations/second.json'));
    expect(lines.join('\n')).toMatch(/^Playing 5 matches of Tic-tac-toe 0\.0\.0:/);
    await expect(simulateGame(folder, { build: '0.4.0' })).rejects.toThrow(
      'There is no build 0.4.0 in this folder. There are: 0.0.0.',
    );
    await expect(
      simulateGame(path.join(folder, '.bgs/0.0.0/build'), { build: '0.0.0' }),
    ).rejects.toThrow('without --build');

    expect(await describeBuild(folder, '0.0.0')).toEqual({
      players: { min: 2, max: 2 },
      bots: [],
    });
    await expect(describeBuild(folder, '0.4.0')).rejects.toThrow('no build 0.4.0');
  });

  it('describes its progress in a terminal', () => {
    const progress = { done: 40, matches: 1000, failed: 0, left: 20_000, threads: [20, 20] };
    expect(describeProgress(progress)).toBe('40 of 1,000 matches, 4.0%, about 20 seconds left');
    expect(describeProgress({ ...progress, failed: 2, left: null })).toBe(
      '40 of 1,000 matches, 4.0%, 2 failed',
    );
  });

  it('writes its progress as lines for another program', TIMEOUT, async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await run(['simulate', folder, '--matches', '4', '--workers', '1', '--progress']);
    const lines = log.mock.calls.flat().map((line) => readSimulationProgress(String(line)));
    expect(lines).toContainEqual({ done: 4, matches: 4, failed: 0, left: 0, threads: [4] });
  });

  it('shows what analytics.json says', TIMEOUT, async () => {
    const file = path.join(folder, 'analytics.json');
    const write = (json: object) => {
      writeFileSync(file, JSON.stringify({ version: 1, ...json }));
    };
    write({ sections: [{ title: 'My section', show: ['turns'] }], others: false });
    const { files } = await simulateGame(folder, { matches: 5, name: 'chosen', page: true });
    const page = readFileSync(String(files.page), 'utf8');
    expect(page).toContain('My section');
    expect(page).not.toContain('Wins by seat');
    write({ hide: ['gold'] });
    await expect(simulateGame(folder, { matches: 5 })).rejects.toThrow('no metric "gold"');

    // A build that is there can be older than the file.
    const lines: string[] = [];
    const playOld = async () => {
      const old = { build: '0.0.0', matches: 5, name: 'old', page: true };
      const result = await simulateGame(folder, { ...old, log: (line) => lines.push(line) });
      return readFileSync(String(result.files.page), 'utf8');
    };
    write({ sections: [{ title: 'My section', show: ['game.gold', 'turns'] }], others: false });
    expect(await playOld()).toContain('My section');
    expect(lines).toContain('This build does not measure: game.gold.');
    writeFileSync(file, '{');
    expect(await playOld()).toContain('Wins by seat');
    expect(lines.at(-1)).toMatch(/^The page shows the usual charts\. .*is not valid JSON/);
  });

  it('says what is wrong before it plays', TIMEOUT, async () => {
    const wrong = (options: Parameters<typeof simulateGame>[1]) => simulateGame(folder, options);
    await expect(wrong({ name: '../out' })).rejects.toThrow(/Use letters/);
    await expect(wrong({ again: 'nothing' })).rejects.toThrow('There is no report "nothing"');
    await expect(wrong({ bots: ['hard'] })).rejects.toThrow('no bot "hard". Choose from: Random.');
    await expect(wrong({ players: 5 })).rejects.toThrow('needs 2 players, but this is 5');
    await expect(run(['simulate', folder, '--matches', 'many'])).rejects.toThrow(
      '--matches needs a whole number from 1, but got "many".',
    );
    await expect(run(['simulate', folder, '--options', '{'])).rejects.toThrow(/needs JSON/);
    await expect(run(['simulate', folder, '--again', 'a', '--seed', 'b'])).rejects.toThrow(
      'it does not go with --seed',
    );
  });

  it('keeps the matches that are over when it is stopped', TIMEOUT, async () => {
    const stop = new AbortController();
    const { report, files } = await simulateGame(folder, {
      matches: 100_000,
      name: 'stopped',
      signal: stop.signal,
      progress: ({ done }) => {
        if (done > 0) stop.abort();
      },
    });
    expect(report.cancelled).toBe(true);
    expect(report.summary.matches).toBeGreaterThan(0);
    expect(existsSync(files.data)).toBe(true);
    expect(describeReport(report)).toContain('stopped early: 100,000 were planned');
  });

  it('prints a summary, and ends with 1 when a match failed', TIMEOUT, async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await run(['simulate', folder, '--matches', '4', '--name', 'fine', '--workers', '1']);
    expect(log.mock.lastCall?.[0]).toContain('Report: ');
    expect(process.exitCode).toBeUndefined();

    const rules = path.join(folder, 'core/src/rules/index.ts');
    const code = readFileSync(rules, 'utf8');
    const mistake =
      "if (state.board[0] === 'p2' && state.board[8] === 'p1') throw new Error('Oops.');";
    writeFileSync(
      rules,
      code.replace('  if (state.board[cell]', `  ${mistake}\n  if (state.board[cell]`),
    );
    await run(['simulate', folder, '--matches', '100', '--seed', 'f', '--workers', '2']);
    expect(process.exitCode).toBe(1);
    expect(log.mock.lastCall?.[0]).toMatch(
      /Failed: \d+\n {2}Game code failed, \d+ matches\. The first is number \d+: .*Oops\./,
    );
    writeFileSync(rules, code);
  });
});
