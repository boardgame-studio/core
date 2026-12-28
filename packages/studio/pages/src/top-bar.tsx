import type { ReactNode } from 'react';

/** The bar of the whole program, above every page but a match. The website has the same one. */
export function TopBar({
  links,
  children,
}: {
  /** Links or buttons to the main pages, next to the name. The open one has `aria-current`. */
  links?: ReactNode;
  /** At the end of the bar. */
  children?: ReactNode;
}) {
  return (
    <header className="top-bar">
      <Logo />
      <span className="brand">Boardgame Studio</span>
      {links !== undefined && (
        <nav aria-label="Main" className="main-links">
          {links}
        </nav>
      )}
      <div className="end">{children}</div>
    </header>
  );
}

/** A placeholder until there is a real one: pieces on a board. */
export function Logo() {
  return (
    <svg aria-hidden viewBox="0 0 26 26" width="26" height="26">
      <g fill="var(--ink)">
        <rect x="1" y="1" width="11" height="11" rx="2.5" />
        <rect x="14" y="14" width="11" height="11" rx="2.5" />
      </g>
      <g fill="var(--quiet)">
        <rect x="14" y="1" width="11" height="11" rx="5.5" />
        <rect x="1" y="14" width="11" height="11" rx="5.5" />
      </g>
    </svg>
  );
}
