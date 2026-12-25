import type { ReactNode } from 'react';

/** The bar of a page that belongs to no game. It looks like the one of the platform's site. */
export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="top-bar">
      <Logo />
      <span className="brand">Boardgame Studio</span>
      {children}
    </header>
  );
}

/** The same placeholder as on the site, until there is a real one: pieces on a board. */
function Logo() {
  return (
    <svg aria-hidden viewBox="0 0 26 26" width="26" height="26">
      <rect x="1" y="1" width="11" height="11" rx="2.5" fill="var(--play)" />
      <rect x="14" y="1" width="11" height="11" rx="5.5" fill="var(--text)" />
      <rect x="1" y="14" width="11" height="11" rx="5.5" fill="var(--text)" />
      <rect x="14" y="14" width="11" height="11" rx="2.5" fill="var(--accent)" />
    </svg>
  );
}
