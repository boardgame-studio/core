import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import type { TerminalHost } from '@boardgame-studio/renderer-protocol';

/** A terminal for a renderer, made of an input and an output stream. */
export interface StreamTerminal extends Omit<TerminalHost, 'reportError'> {
  /** Resolves when the input ends, for example after Ctrl+D or Ctrl+C. */
  readonly closed: Promise<void>;
  readonly close: () => void;
}

/** Reads lines from `input` in order, and writes to `output`. */
export function createStreamTerminal(
  input: Readable,
  output: Writable & { readonly columns?: number },
): StreamTerminal {
  const lines = createInterface({ input, terminal: false });
  const typed: string[] = [];
  const readers: ((line: string | null) => void)[] = [];
  let isClosed = false;
  const closed = Promise.withResolvers<undefined>();

  lines.on('line', (line) => {
    const read = readers.shift();
    if (read) read(line);
    else typed.push(line);
  });
  lines.on('close', () => {
    isClosed = true;
    for (const read of readers.splice(0)) read(null);
    closed.resolve(undefined);
  });

  return {
    write: (text) => {
      output.write(text);
    },
    readLine: () =>
      new Promise((resolve) => {
        const line = typed.shift();
        if (line !== undefined) resolve(line);
        else if (isClosed) resolve(null);
        else readers.push(resolve);
      }),
    get columns() {
      return output.columns ?? 80;
    },
    reportNotice: (message) => {
      output.write(`(${message})\n`);
    },
    closed: closed.promise,
    close: () => {
      lines.close();
    },
  };
}
