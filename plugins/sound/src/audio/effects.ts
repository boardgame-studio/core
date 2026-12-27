/** One sound, or several that take turns so that a repeat does not tire. Each is the ID of an asset. */
export type Files = string | readonly string[];

/** A short sound. */
export interface Effect {
  readonly files: Files;
  /** From 0 to 1, beside the volume of the player. The default is 1. */
  readonly volume?: number;
  /** How far the pitch may go up or down each time, as a part of it. The default is 0.04. */
  readonly pitch?: number;
  /** The music becomes quieter while it plays. */
  readonly isImportant?: boolean;
}

/** Just the files, or more about the effect. */
export type EffectInput = Files | Effect;

const PITCH = 0.04;

const isFiles = (input: EffectInput): input is Files =>
  typeof input === 'string' || Array.isArray(input);

export function toEffect(input: EffectInput): Required<Effect> & { readonly files: string[] } {
  const effect = isFiles(input) ? { files: input } : input;
  const { files, volume = 1, pitch = PITCH, isImportant = false } = effect;
  return { files: typeof files === 'string' ? [files] : [...files], volume, pitch, isImportant };
}

/** Chooses one of the files, and not the one from the last time when there are others. */
export function chooseFile(
  files: readonly string[],
  last: string | undefined,
  random: () => number = Math.random,
): string | undefined {
  const others = files.length > 1 ? files.filter((file) => file !== last) : files;
  return others[Math.floor(random() * others.length)];
}

/**
 * Where a sound begins, in seconds. A recording often has some silence first, and then a card would
 * be heard after it has landed.
 */
export function findStart(samples: Float32Array, rate: number): number {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const first = samples.findIndex((sample) => Math.abs(sample) > peak * 0.05);
  // A little before it, so that the beginning is not cut.
  return Math.max(first / rate - 0.01, 0);
}

/** People hear loudness in steps of a ratio, so the middle of a slider must be far below half. */
export const toGain = (volume: number): number => volume * volume;
