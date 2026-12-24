import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { isDeepStrictEqual } from 'node:util';
import { findBreakingChanges, mayBreak, type GameFacts } from '@boardgame-studio/sdk';
import { Problem, readProject } from '@boardgame-studio/studio-project';
import type { VersionFacts } from './build-source.js';

/** What a build changes for people: a repair, something new, or a game that plays differently. */
export const CHANGES = ['patch', 'minor', 'major', 'keep'] as const;
export type Change = (typeof CHANGES)[number];

const MEANING: Record<Change, string> = {
  patch: 'a repair',
  minor: 'something new',
  major: 'the game plays differently',
  keep: 'the same version',
};

/** The version after `version`. A game without one starts from 0.0.0. */
export function nextVersion(version: string | undefined, change: Change): string | undefined {
  if (change === 'keep') return version;
  const [major = 0, minor = 0, patch = 0] = (version ?? '0.0.0').split('.').map(Number);
  const next = {
    patch: [major, minor, patch + 1],
    minor: [major, minor + 1, 0],
    major: [major + 1, 0, 0],
  };
  return next[change].join('.');
}

/** The one change that the options name, or `null` when they name none. */
export function changeOf(values: Readonly<Partial<Record<Change, boolean>>>): Change | null {
  const [change = null, ...more] = CHANGES.filter((name) => values[name] === true);
  if (more.length > 0) {
    throw new Problem(`Choose one of ${CHANGES.map((name) => `--${name}`).join(', ')}.`);
  }
  return change;
}

/** What breaks with the build before, and what the version has to say because of it. */
export interface Break {
  readonly changes: readonly string[];
  readonly since: string;
}

/** `null` when nothing breaks. */
export function findBreak(facts: GameFacts, before: VersionFacts | undefined): Break | null {
  if (before === undefined) return null;
  const changes = findBreakingChanges(before.facts, facts);
  return changes.length === 0 ? null : { changes, since: before.version };
}

export interface VersionChoice {
  /** The version of the build, or `undefined` when the game has none. */
  readonly version: string | undefined;
  /** What to print, or `null` when the version stays. */
  readonly text: string | null;
  /** Puts the version from before back, for a build that failed. */
  readonly undo: () => void;
}

/**
 * Asks what the build changes, and writes the new version to `game.json`. `change` answers without
 * asking. Without `ask`, as in a script, the version stays. `broken` is what the version should
 * say: the question suggests it, and another choice gets a note. Throws a `Problem`.
 */
export async function chooseVersion(
  folder: string,
  change: Change | null,
  ask: ((question: string) => Promise<string>) | null,
  broken: Break | null = null,
): Promise<VersionChoice> {
  const { folder: place, manifest } = readProject(folder);
  const stays: VersionChoice = { version: manifest.version, text: null, undo: () => undefined };
  if (manifest.manifestVersion !== 4) {
    if (change === null || change === 'keep') return stays;
    throw new Problem('Only a game with "manifestVersion": 4 in its game.json has a version.');
  }
  const { version } = manifest;
  const chosen = change ?? (ask === null ? 'keep' : await askChange(version, ask, broken));
  const next = nextVersion(version, chosen);
  const note = noteOf(next, broken);
  if (next === undefined || next === version) return { ...stays, text: note };
  const file = path.join(place, 'game.json');
  const before = readFileSync(file, 'utf8');
  const after = withVersion(before, next);
  writeFileSync(file, after);
  return {
    version: next,
    text: [
      `Version ${next}, in game.json${version === undefined ? '' : `. It was ${version}`}.`,
      ...(note === null ? [] : [note]),
    ].join('\n'),
    undo: () => {
      // Someone may have edited the file during the build.
      if (readFileSync(file, 'utf8') === after) writeFileSync(file, before);
    },
  };
}

const fits = (version: string | undefined, { since }: Break) =>
  version !== undefined && mayBreak(since, version);

/** A choice that does not say what changed is allowed: only the platform knows what it has. */
function noteOf(version: string | undefined, broken: Break | null): string | null {
  if (version === undefined || broken === null || fits(version, broken)) return null;
  const { changes, since } = broken;
  return `Note: ${changes.join('. ')} since ${since}. If the platform has ${since}, it refuses this build as ${version}.`;
}

async function askChange(
  version: string | undefined,
  ask: (question: string) => Promise<string>,
  broken: Break | null,
): Promise<Change> {
  const isFine = broken === null || fits(version, broken);
  const suggested = isFine
    ? undefined
    : CHANGES.find((change) => fits(nextVersion(version, change), broken));
  const lines = CHANGES.map((change, index) => {
    const next = nextVersion(version, change) ?? 'none';
    const mark = change === suggested ? '  <- suggested' : '';
    return `  ${String(index + 1)}  ${change.padEnd(6)} ${next.padEnd(9)} ${MEANING[change]}${mark}`;
  });
  const reason = isFine
    ? ''
    : `${broken.changes.join('.\n')}.\nThis breaks with ${broken.since}, so the version should say so.\n`;
  const title = `${reason}${
    version === undefined
      ? 'The game has no version yet. What is this build?'
      : `The version is ${version}. What does this build change?`
  }`;
  let question = `${title}\n${lines.join('\n')}\nChoose 1 to 4, or press Enter to keep it: `;
  for (;;) {
    const answer = (await ask(question)).trim().toLowerCase();
    if (answer === '') return 'keep';
    const change = CHANGES[Number(answer) - 1] ?? CHANGES.find((name) => name === answer);
    if (change !== undefined) return change;
    question = 'That is not one of them. Choose 1 to 4, or press Enter to keep it: ';
  }
}

/** `game.json` with another version, and otherwise as its author wrote it. */
function withVersion(text: string, version: string): string {
  const wanted = { ...(JSON.parse(text) as Record<string, unknown>), version };
  const value = JSON.stringify(version);
  const edits = [
    text.replace(/("version"\s*:\s*)"[^"]*"/, `$1${value}`),
    // Without a version yet: a line of its own after the ID.
    text.replace(/^([ \t]*)("id"\s*:\s*"[^"]*",)/m, `$1$2\n$1"version": ${value},`),
  ];
  const isRight = (edit: string) => {
    try {
      return isDeepStrictEqual(JSON.parse(edit), wanted);
    } catch {
      return false;
    }
  };
  return edits.find(isRight) ?? `${JSON.stringify(wanted, null, 2)}\n`;
}

/** Asks in the terminal, or `null` when nobody is there to answer. */
export function terminalQuestion(): ((question: string) => Promise<string>) | null {
  const { stdin: input, stdout: output } = process;
  if (!input.isTTY || !output.isTTY) return null;
  return async (question) => {
    const lines = createInterface({ input, output });
    try {
      return await new Promise<string>((resolve, reject) => {
        // Also Ctrl+C and Ctrl+D, which close it. After an answer this changes nothing.
        lines.once('close', () => {
          reject(new Problem('Stopped. The version stays.'));
        });
        lines.question(question).then(resolve, reject);
      });
    } finally {
      lines.close();
    }
  };
}
