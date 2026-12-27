/** What the player chose for the sound of all games. The volumes stay when the sound is off. */
export interface SoundChoice {
  readonly isOn: boolean;
  /** From 0 to 1. */
  readonly effects: number;
  readonly music: number;
}

/** Music stays behind the effects, and behind people who talk. */
export const DEFAULT_SOUND: SoundChoice = { isOn: true, effects: 0.8, music: 0.4 };

const KEY = 'bgs:sound';
const listeners = new Set<() => void>();

/** The last text and what it means, so that the same choice stays the same object. */
let known: { readonly text: string | null; readonly choice: SoundChoice } = {
  text: null,
  choice: DEFAULT_SOUND,
};

/** A damaged choice counts as none. */
export function readSound(): SoundChoice {
  const text = localStorage.getItem(KEY);
  if (text !== known.text) known = { text, choice: parse(text) };
  return known.choice;
}

export function changeSound(change: Partial<SoundChoice>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...readSound(), ...change }));
  for (const listener of [...listeners]) listener();
}

/** What a game gets: the volumes as they are now, and zero for what is off. */
export function readVolumes(): { readonly effects: number; readonly music: number } {
  const { isOn, effects, music } = readSound();
  return isOn ? { effects, music } : { effects: 0, music: 0 };
}

/** Also hears a change in another window. Returns a function that removes the listener. */
export function onVolumesChange(listener: () => void): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === KEY || key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function parse(text: string | null): SoundChoice {
  if (text === null) return DEFAULT_SOUND;
  try {
    const found = JSON.parse(text) as Partial<Record<keyof SoundChoice, unknown>> | null;
    return {
      isOn: found?.isOn !== false,
      effects: toVolume(found?.effects, DEFAULT_SOUND.effects),
      music: toVolume(found?.music, DEFAULT_SOUND.music),
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

const toVolume = (value: unknown, otherwise: number): number =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : otherwise;
