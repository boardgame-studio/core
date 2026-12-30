import { type Brand, Logo } from './logo.js';

/**
 * A game is on its way: the cards of the logo are shuffled, and a bar moves. Nobody knows how long it
 * takes, so the bar shows no share. A quick start shows nothing, because it would only flash. The style
 * is in `theme.css`, for the Studio, the match tools and the website.
 */
export function LoadingGame({ label, brand = 'studio' }: { label: string; brand?: Brand }) {
  return (
    <div role="status" className="loading-game">
      <Logo brand={brand} size={72} isLoading />
      <span>{label}</span>
      <span aria-hidden className="loading-bar" />
    </div>
  );
}
