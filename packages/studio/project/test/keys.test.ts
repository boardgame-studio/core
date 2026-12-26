import { describe, expect, it } from 'vitest';
import {
  describeSettings,
  getPlatformAddress,
  removeKey,
  SettingsStore,
  storeKey,
} from '../src/index.js';
import { createFolder } from './game-folder.js';

const KEY = 'bgs_upload_test123';
const store = (environment = {}) => new SettingsStore(createFolder(), environment);

describe('the keys', () => {
  it('are stored as they were pasted, and never described', () => {
    const settings = store();
    expect(describeSettings(settings)).toMatchObject({
      keys: { platform: 'none', anthropic: 'none' },
      platform: 'https://cardboardgames.dev',
    });
    storeKey(settings, 'platform', ` BGS_UPLOAD_KEY=${KEY}\n`);
    expect(settings.getKey('BGS_UPLOAD_KEY')?.value).toBe(KEY);
    expect(describeSettings(settings).keys).toEqual({ platform: 'file', anthropic: 'none' });
    expect(JSON.stringify(describeSettings(settings))).not.toContain(KEY);
    removeKey(settings, 'platform');
    expect(describeSettings(settings).keys.platform).toBe('none');
  });

  it('refuse something else as an upload key, and keep the one from before', () => {
    const settings = store();
    storeKey(settings, 'platform', KEY);
    expect(() => {
      storeKey(settings, 'platform', 'sk-other');
    }).toThrow(/^That is not an upload key\. (?!.*sk-other)/);
    expect(settings.getKey('BGS_UPLOAD_KEY')?.value).toBe(KEY);
  });

  it('go only to a platform that nobody can listen to', () => {
    const at = (url: string) => store({ BGS_PLATFORM_URL: url });
    expect(getPlatformAddress(at('http://localhost:3000/x'))).toBe('http://localhost:3000');
    expect(() => getPlatformAddress(at('http://example.com'))).toThrow('https://');
    expect(describeSettings(at('http://example.com')).platform).toBeNull();
  });
});
