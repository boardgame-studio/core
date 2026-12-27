/** How loud the player wants each kind of sound, from 0 to 1. With 0, it is off. */
export interface SoundVolumes {
  /** Short sounds, such as a card that lands. */
  readonly effects: number;
  readonly music: number;
}

/**
 * What the player wants to hear. The page around the game has the controls, so that they are the
 * same for every game, and a renderer has none of its own.
 */
export interface SoundHost {
  readonly volumes: SoundVolumes;
  /**
   * Calls the listener after each change, and not at first. The controls appear when a renderer
   * listens. Returns a function that removes the listener.
   */
  readonly onChange: (listener: (volumes: SoundVolumes) => void) => () => void;
}

/** The host's side of the sound. */
export interface SoundControl {
  /** Give this to the renderer. */
  readonly sound: SoundHost;
  readonly set: (volumes: SoundVolumes) => void;
  /** Whether a renderer listens, which means that it can play sounds. */
  readonly isUsed: boolean;
}

/** Without the volumes of a page, a game is silent. */
export const NO_SOUND: SoundVolumes = { effects: 0, music: 0 };

/** Makes the sound of a host. */
export function createSoundControl(volumes: SoundVolumes = NO_SOUND): SoundControl {
  const listeners = new Set<(volumes: SoundVolumes) => void>();
  let current = volumes;
  return {
    sound: {
      get volumes() {
        return current;
      },
      onChange: (listener) => {
        // Two calls with the same function are two listeners.
        const own = (next: SoundVolumes) => {
          listener(next);
        };
        listeners.add(own);
        return () => {
          listeners.delete(own);
        };
      },
    },
    set: (next) => {
      if (next.effects === current.effects && next.music === current.music) return;
      current = next;
      for (const listener of [...listeners]) listener(next);
    },
    get isUsed() {
      return listeners.size > 0;
    },
  };
}
