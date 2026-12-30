/** What something is for, as a color. The names are the ones of `theme.css`. */
export type Tone = 'make' | 'play' | 'test' | 'learn' | 'ai' | 'share';

/** The color of an icon. In full, so that Tailwind finds the classes. */
export const ICON: Readonly<Record<Tone, string>> = {
  make: '[&_svg]:text-make-ink',
  play: '[&_svg]:text-play-ink',
  test: '[&_svg]:text-test-ink',
  learn: '[&_svg]:text-learn-ink',
  ai: '[&_svg]:text-ai-ink',
  share: '[&_svg]:text-share-ink',
};

/** A box in the color, for a button. Its text stays white, and its icon has the full color. */
export const BOX: Readonly<Record<Tone, string>> = {
  make: 'border-make/45 bg-make/16',
  play: 'border-play/45 bg-play/16',
  test: 'border-test/45 bg-test/16',
  learn: 'border-learn/45 bg-learn/16',
  ai: 'border-ai/45 bg-ai/16',
  share: 'border-share/45 bg-share/16',
};

/** A small text on its own color, for a badge or a tag. */
export const TINT: Readonly<Record<Tone, string>> = {
  make: 'bg-make/16 text-make-ink',
  play: 'bg-play/16 text-play-ink',
  test: 'bg-test/16 text-test-ink',
  learn: 'bg-learn/16 text-learn-ink',
  ai: 'bg-ai/16 text-ai-ink',
  share: 'bg-share/16 text-share-ink',
};

const TONES = Object.keys(TINT) as Tone[];

/** The same color for the same text each time, so that a tag looks alike everywhere. */
export function toneOf(text: string): Tone {
  let sum = 0;
  for (const letter of text) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) % 9973;
  return TONES[sum % TONES.length] ?? 'make';
}
