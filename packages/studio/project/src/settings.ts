import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { z } from '@boardgame-studio/sdk';
import { localSettingsSchema, type LocalSettings } from '@boardgame-studio/studio-protocol';
import { Problem } from './problem.js';

/** The variable with the key for the models of Anthropic. */
export const ANTHROPIC_KEY = 'ANTHROPIC_API_KEY';

export const DEFAULT_SETTINGS: LocalSettings = {
  port: 4700,
  botTimeLimit: 5000,
  aiModel: 'claude-sonnet-5-6',
};

/** Where a key comes from. The environment of the server wins over the file. */
export type KeySource = 'environment' | 'file';

/**
 * The settings of the local server for this developer, in `settings.json`, and the keys in `.env`,
 * which only the developer can read. Both are in `~/.boardgame-studio`, outside every game folder,
 * so the server of a game never serves them.
 *
 * The files are read each time, because several Studios can run at once.
 */
export class SettingsStore {
  readonly #file: string;
  readonly #keyFile: string;
  readonly #environment: Readonly<Record<string, string | undefined>>;

  constructor(
    home = process.env.BGS_HOME ?? path.join(homedir(), '.boardgame-studio'),
    environment: Readonly<Record<string, string | undefined>> = process.env,
  ) {
    this.#file = path.join(home, 'settings.json');
    this.#keyFile = path.join(home, '.env');
    this.#environment = environment;
  }

  /** The settings, with the defaults for those that the file does not have. */
  read(): LocalSettings {
    if (!existsSync(this.#file)) return DEFAULT_SETTINGS;
    try {
      const saved = z
        .record(z.string(), z.unknown())
        .parse(JSON.parse(readFileSync(this.#file, 'utf8')));
      // Files from before the word "bot" call the limit `agentTimeLimit`.
      const { agentTimeLimit, ...rest } = saved;
      const old = agentTimeLimit === undefined ? {} : { botTimeLimit: agentTimeLimit };
      return localSettingsSchema.parse({ ...DEFAULT_SETTINGS, ...old, ...rest });
    } catch {
      throw new Problem(
        `The settings in ${this.#file} are damaged. Correct the file, or delete it to use the defaults.`,
      );
    }
  }

  /** Changes some settings, and returns all of them. */
  change(update: Partial<LocalSettings>): LocalSettings {
    const settings = localSettingsSchema.parse({ ...this.read(), ...update });
    writeSafely(this.#file, `${JSON.stringify(settings, null, 2)}\n`, 0o644);
    return settings;
  }

  /** Returns a key and where it comes from, or `null` when it is not set. */
  getKey(name: string): { readonly value: string; readonly source: KeySource } | null {
    const fromEnvironment = this.#environment[name]?.trim();
    if (fromEnvironment) return { value: fromEnvironment, source: 'environment' };
    const fromFile = this.#readKeys().get(name);
    return fromFile ? { value: fromFile, source: 'file' } : null;
  }

  /** Stores a key in the file. A key in the environment still wins. */
  setKey(name: string, value: string): void {
    const key = value.trim();
    if (key === '' || /[\s"\\]/.test(key)) {
      throw new Problem('A key is one word, without spaces or quotes.');
    }
    this.#writeKeys(new Map([...this.#readKeys(), [name, key]]));
  }

  removeKey(name: string): void {
    const keys = this.#readKeys();
    if (!keys.delete(name)) return;
    this.#writeKeys(keys);
  }

  #readKeys(): Map<string, string> {
    if (!existsSync(this.#keyFile)) return new Map();
    return parseEnv(readFileSync(this.#keyFile, 'utf8'));
  }

  #writeKeys(keys: ReadonlyMap<string, string>): void {
    const lines = [...keys].map(([name, value]) => `${name}=${value}`);
    const text = ['# Keys of the Boardgame Studio. Only you can read this file.', ...lines, ''];
    writeSafely(this.#keyFile, text.join('\n'), 0o600);
  }
}

/** Reads `NAME=value` lines. Empty lines, comments and quotes around a value are allowed. */
export function parseEnv(text: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const found = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!found) continue;
    const [, name = '', raw = ''] = found;
    const quoted = /^(["'])(.*)\1$/.exec(raw);
    values.set(name, quoted ? (quoted[2] ?? '') : raw.replace(/\s+#.*$/, ''));
  }
  return values;
}

/** Writes the whole file or nothing, readable as `mode` says, also when the file existed before. */
function writeSafely(file: string, text: string, mode: number): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${String(process.pid)}.tmp`;
  writeFileSync(temporary, text, { mode });
  chmodSync(temporary, mode);
  renameSync(temporary, file);
}
