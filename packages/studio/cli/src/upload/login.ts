import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { text as readAll } from 'node:stream/consumers';
import { Problem, type SettingsStore } from '@boardgame-studio/studio-project';
import { addressOf, isUploadKey, UPLOAD_KEY } from './platform.js';

/**
 * Asks for an upload key and keeps it in `~/.boardgame-studio/.env`. Returns what to tell the
 * developer. The key is no argument of the command, because the history of a shell keeps those.
 */
export async function keepUploadKey(
  settings: SettingsStore,
  read: (question: string) => Promise<string> = readSecret,
): Promise<string> {
  const given = await read(
    `Make a key at ${addressOf(settings)}/settings and paste it here. It is not shown: `,
  );
  // The platform offers the whole line of the file to copy.
  const key = given.trim().replace(/^BGS_UPLOAD_KEY=/, '');
  if (!isUploadKey(key)) {
    throw new Problem('That is not an upload key. It begins with "bgs_upload_". Nothing changed.');
  }
  settings.setKey(UPLOAD_KEY, key);
  return settings.getKey(UPLOAD_KEY)?.source === 'environment'
    ? `Saved. But ${UPLOAD_KEY} is also set in this terminal, and that one wins.`
    : 'Saved. Now bgs build --upload and bgs simulate --upload send to the platform.';
}

/** Reads a line without showing it. From a pipe, it reads everything. */
async function readSecret(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) return readAll(stdin);
  stdout.write(question);
  const nowhere = new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    },
  });
  const lines = createInterface({ input: stdin, output: nowhere, terminal: true });
  try {
    return await new Promise<string>((resolve, reject) => {
      // Also Ctrl+C and Ctrl+D, which close it. After an answer this changes nothing.
      lines.once('close', () => {
        reject(new Problem('Stopped. Nothing changed.'));
      });
      lines.question('').then(resolve, reject);
    });
  } finally {
    lines.close();
    stdout.write('\n');
  }
}
