import { SettingsIcon } from '@boardgame-studio/studio-pages';
import { SETTINGS_PAGE } from '@boardgame-studio/studio-protocol';
import type { MouseEvent, ReactNode } from 'react';

const CHANGE = 'bgs:navigate';

/** Shows another page of the Studio without loading the Studio again. */
export function navigate(pathname: string): void {
  history.pushState(null, '', pathname);
  window.dispatchEvent(new Event(CHANGE));
}

/** For `useSyncExternalStore`. */
export function subscribeToPath(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(CHANGE, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(CHANGE, listener);
  };
}

export const getPath = (): string => location.pathname;

/** A link to another page of the Studio. A new tab still works as usual. */
export function Link({
  to,
  children,
  ...rest
}: {
  to: string;
  children: ReactNode;
  'aria-label'?: string;
  'aria-current'?: 'page' | undefined;
  title?: string;
}) {
  const follow = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} onClick={follow} {...rest}>
      {children}
    </a>
  );
}

/** The cog at the right end of the bar. */
export function SettingsLink({ isCurrent = false }: { isCurrent?: boolean }) {
  return (
    <Link
      to={SETTINGS_PAGE}
      aria-label="Settings"
      title="Settings"
      aria-current={isCurrent ? 'page' : undefined}
    >
      <SettingsIcon />
    </Link>
  );
}
