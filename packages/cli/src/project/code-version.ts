import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { CodeVersion } from '@boardgame-studio/studio-protocol';

const run = promisify(execFile);

/** Returns `null` without git, outside of a repository, and before the first commit. */
export async function getCodeVersion(folder: string): Promise<CodeVersion | null> {
  const git = async (...args: readonly string[]) => {
    const { stdout } = await run('git', ['-C', folder, ...args]);
    return stdout.trim();
  };
  try {
    const commit = await git('rev-parse', '--verify', 'HEAD');
    // Other games in the same repository, and saved matches, do not change this game.
    const changes = await git('status', '--porcelain', '--', '.', ':(exclude).bgs');
    return { commit, hasChanges: changes !== '' };
  } catch {
    return null;
  }
}
