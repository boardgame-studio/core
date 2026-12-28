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
