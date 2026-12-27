import { describe, expect, it } from 'vitest';
import { createSoundControl, NO_SOUND, type SoundVolumes } from '../src/index.js';

describe('the sound of a host', () => {
  it('is silent until the page says something else', () => {
    expect(createSoundControl().sound.volumes).toEqual(NO_SOUND);
  });

  it('tells a renderer about changes, and only about those', () => {
    const control = createSoundControl({ effects: 1, music: 0.5 });
    const heard: SoundVolumes[] = [];
    expect(control.isUsed).toBe(false);
    const stop = control.sound.onChange((volumes) => heard.push(volumes));
    expect(control.isUsed).toBe(true);
    control.set({ effects: 1, music: 0.5 });
    expect(heard).toEqual([]);
    control.set({ effects: 0, music: 0 });
    expect(heard).toEqual([NO_SOUND]);
    expect(control.sound.volumes).toEqual(NO_SOUND);
    stop();
    control.set({ effects: 1, music: 1 });
    expect(heard).toHaveLength(1);
    expect(control.isUsed).toBe(false);
  });
});
