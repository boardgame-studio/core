import type { KeyName, SettingsInfo } from '@boardgame-studio/studio-protocol';
import { Problem } from './problem.js';
import { ANTHROPIC_KEY, type SettingsStore } from './settings.js';

/** The variable with the secret key that may add results and builds to the games of its owner. */
export const UPLOAD_KEY = 'BGS_UPLOAD_KEY';
/** The variable with the address of another platform, such as one for tests. */
const PLATFORM_URL = 'BGS_PLATFORM_URL';
const DEFAULT_PLATFORM = 'https://cardboardgames.dev';

/** The variable of each key, in the environment and in the file. */
export const KEY_VARIABLES: Readonly<Record<KeyName, string>> = {
  platform: UPLOAD_KEY,
  anthropic: ANTHROPIC_KEY,
};

export function isUploadKey(text: string): boolean {
  return /^bgs_upload_\w+$/.test(text);
}

/** The address of the platform, without a slash at the end. Throws a `Problem`. */
export function getPlatformAddress(settings: SettingsStore): string {
  const text = settings.getKey(PLATFORM_URL)?.value ?? DEFAULT_PLATFORM;
  const url = URL.parse(text);
  const isLocal = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
  // Over plain HTTP, others on the network could read the key.
  if (!url || !(url.protocol === 'https:' || (url.protocol === 'http:' && isLocal))) {
    throw new Problem(`${PLATFORM_URL} needs an address with https://, but got "${text}".`);
  }
  return url.origin;
}

/** The key in what the developer has pasted. Throws a `Problem`, which never contains the key. */
export function readKey(name: KeyName, given: string): string {
  let key = given.trim();
  if (name === 'platform') {
    // The platform offers the whole line of the file to copy.
    key = key.replace(new RegExp(`^${UPLOAD_KEY}=`), '');
    if (!isUploadKey(key)) {
      throw new Problem(
        'That is not an upload key. It begins with "bgs_upload_". Nothing changed.',
      );
    }
  }
  if (key === '' || /[\s"\\]/.test(key)) {
    throw new Problem('A key is one word, without spaces or quotes.');
  }
  return key;
}

/** Stores a key as the developer has pasted it. Throws a `Problem`, which never contains the key. */
export function storeKey(settings: SettingsStore, name: KeyName, given: string): void {
  settings.setKey(KEY_VARIABLES[name], readKey(name, given));
}

export function removeKey(settings: SettingsStore, name: KeyName): void {
  settings.removeKey(KEY_VARIABLES[name]);
}

/** What a page may know: the settings, and where each key comes from. It never contains a key. */
export function describeSettings(settings: SettingsStore): SettingsInfo {
  const statusOf = (name: KeyName) => settings.getKey(KEY_VARIABLES[name])?.source ?? 'none';
  return {
    settings: settings.read(),
    keys: { platform: statusOf('platform'), anthropic: statusOf('anthropic') },
    platform: findAddress(settings),
  };
}

function findAddress(settings: SettingsStore): string | null {
  try {
    return getPlatformAddress(settings);
  } catch (error) {
    if (error instanceof Problem) return null;
    throw error;
  }
}
