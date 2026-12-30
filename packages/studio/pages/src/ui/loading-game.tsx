/**
 * A game is on its way: its pieces take their places, and a bar moves. Nobody knows how long it takes,
 * so the bar shows no share. A quick start shows nothing, because it would only flash. The style is in
 * `theme.css`, for the Studio, the match tools and the website.
 */
export function LoadingGame({ label }: { label: string }) {
  return (
    <div role="status" className="loading-game">
      <svg aria-hidden viewBox="0 0 26 26" width="56" height="56">
        <rect x="1" y="1" width="11" height="11" rx="2.5" />
        <rect x="14" y="1" width="11" height="11" rx="5.5" />
        <rect x="14" y="14" width="11" height="11" rx="2.5" />
        <rect x="1" y="14" width="11" height="11" rx="5.5" />
      </svg>
      <span>{label}</span>
      <span aria-hidden className="loading-bar" />
    </div>
  );
}
