import { readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANTHROPIC_KEY, DEFAULT_SETTINGS, SettingsStore, parseEnv } from '../src/index.js';
import { createFolder } from './game-folder.js';

describe('SettingsStore', () => {
  it('starts with the defaults, and keeps the changes', () => {
    const home = createFolder();
    const settings = new SettingsStore(home, {});
    expect(settings.read()).toEqual(DEFAULT_SETTINGS);
    settings.change({ agentTimeLimit: 8000 });
    expect(new SettingsStore(home, {}).read()).toEqual({
      ...DEFAULT_SETTINGS,
      agentTimeLimit: 8000,
    });
    expect(() => settings.change({ port: 0 })).toThrow();
  });

  it('explains a damaged file', () => {
    const home = createFolder();
    writeFileSync(path.join(home, 'settings.json'), '{ "port": "many" }');
    expect(() => new SettingsStore(home, {}).read()).toThrow(/settings\.json are damaged/);
  });

  it('keeps keys in a file that only the developer can read, and prefers the environment', () => {
    const home = createFolder();
    const settings = new SettingsStore(home, {});
    expect(settings.getKey(ANTHROPIC_KEY)).toBeNull();
    settings.setKey(ANTHROPIC_KEY, ' sk-test-1 ');
    expect(settings.getKey(ANTHROPIC_KEY)).toEqual({ value: 'sk-test-1', source: 'file' });
    const file = path.join(home, '.env');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, 'utf8')).toContain(`${ANTHROPIC_KEY}=sk-test-1\n`);

    const withVariable = new SettingsStore(home, { [ANTHROPIC_KEY]: 'sk-test-2' });
    expect(withVariable.getKey(ANTHROPIC_KEY)).toEqual({
      value: 'sk-test-2',
      source: 'environment',
    });

    settings.removeKey(ANTHROPIC_KEY);
    expect(settings.getKey(ANTHROPIC_KEY)).toBeNull();
    expect(() => {
      settings.setKey(ANTHROPIC_KEY, 'two words');
    }).toThrow(/one word/);
  });

  it('reads the usual forms of .env files', () => {
    const text = '# comment\nA=1\nexport B = "two words"\nC=\'x\'\nD=4 # note\n\nnot a line';
    expect(Object.fromEntries(parseEnv(text))).toEqual({ A: '1', B: 'two words', C: 'x', D: '4' });
  });
});
