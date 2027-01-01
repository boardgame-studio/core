import type { ReactNode } from 'react';
import { Logo } from '@boardgame-studio/design-system/logo';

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
      <Logo brand="studio" />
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
