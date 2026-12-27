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

/** Changes it for all games. */
export function changeSound(change: Partial<SoundChoice>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...readSound(), ...change }));
  for (const listener of [...listeners]) listener();
}

/** Keeps the choice outside of this page, for a program whose pages do not share their storage. */
export interface SoundStore {
  /** What another page can have changed, or `null` when nothing was chosen yet. */
  readonly read: () => Promise<unknown>;
  readonly write: (choice: SoundChoice) => Promise<void>;
}

/** Follows a store, also when the page comes back to the front. Returns a function that ends it. */
export function followStore(store: SoundStore): () => void {
  let isEnded = false;
  /** The last choice that both sides have. */
  let shared: SoundChoice | null = null;
  const load = async () => {
    const before = readSound();
    const found = await store.read().catch(() => null);
    // The player was faster than the answer.
    if (isEnded || found === null || readSound() !== before) return;
    shared = parse(JSON.stringify(found));
    changeSound(shared);
  };
  const save = () => {
    const choice = readSound();
    if (JSON.stringify(choice) === JSON.stringify(shared)) return;
    shared = choice;
    // Without the store, this page still follows the choice.
    store.write(choice).catch(() => undefined);
  };
  const loadAgain = () => {
    if (!document.hidden) void load();
  };
  const stop = onSoundChange(save);
  window.addEventListener('focus', loadAgain);
  document.addEventListener('visibilitychange', loadAgain);
  void load();
  return () => {
    isEnded = true;
    stop();
    window.removeEventListener('focus', loadAgain);
    document.removeEventListener('visibilitychange', loadAgain);
  };
}

/** What a game gets: the volumes as they are now, and zero for what is off. */
export function readVolumes(): { readonly effects: number; readonly music: number } {
  const { isOn, effects, music } = readSound();
  return isOn ? { effects, music } : { effects: 0, music: 0 };
}

/** Also hears a change in another window. Returns a function that removes the listener. */
export function onSoundChange(listener: () => void): () => void {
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
