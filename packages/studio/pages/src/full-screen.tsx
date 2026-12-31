import { ChevronDown, Maximize, Minimize } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

/** `game` shows only the game, and `bar` also the bar of the match, above it. */
type FullScreen = 'off' | 'game' | 'bar';

/** `page.css` hides the bar and the tools with it, on every page that has a match. */
const ATTRIBUTE = 'data-full-screen';

let state: FullScreen = 'off';
const listeners = new Set<() => void>();

function change(next: FullScreen): void {
  if (next === state) return;
  state = next;
  if (next === 'off') document.documentElement.removeAttribute(ATTRIBUTE);
  else document.documentElement.setAttribute(ATTRIBUTE, next);
  for (const listener of listeners) listener();
}

/** The browser ends it by itself too, such as with Escape. */
const follow = () => {
  if (document.fullscreenElement === null) leave();
};

/** Escape, where the browser has no full screen of its own to end. */
const press = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && document.fullscreenElement === null) leave();
};

function enter(): void {
  change('game');
  document.addEventListener('fullscreenchange', follow);
  window.addEventListener('keydown', press);
  const root = document.documentElement;
  // An iPhone has no full screen for a page. The game fills the window there.
  if (!('requestFullscreen' in root)) return;
  root.requestFullscreen({ navigationUI: 'hide' }).then(
    () => {
      if (state === 'off') void document.exitFullscreen().catch(() => undefined);
    },
    () => undefined,
  );
}

function leave(): void {
  if (state === 'off') return;
  change('off');
  document.removeEventListener('fullscreenchange', follow);
  window.removeEventListener('keydown', press);
  if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Shows only the game on the whole screen. It belongs into the bar of a match, which has the class
 * `match-bar`. The bar is hidden then, and a small tongue at the top shows it again. Full screen ends
 * together with the bar.
 */
export function FullScreenButton() {
  const shown = useSyncExternalStore(
    subscribe,
    () => state,
    () => 'off' as const,
  );
  useEffect(() => leave, []);
  const isFull = shown !== 'off';
  const name = isFull ? 'Leave full screen' : 'Full screen';
  const Icon = isFull ? Minimize : Maximize;
  return (
    // `tools.css` has a style only for what is inside `studio-tools`.
    <div className="studio-tools">
      <button
        type="button"
        className="bar-button"
        aria-label={name}
        title={name}
        onClick={isFull ? leave : enter}
      >
        <Icon aria-hidden size={20} />
      </button>
      {isFull && createPortal(<Tongue isOpen={shown === 'bar'} />, document.body)}
    </div>
  );
}

/** It has a place of its own, because the bar around the button is hidden. */
function Tongue({ isOpen }: { isOpen: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The button that had the focus is hidden now.
    button.current?.focus({ preventScroll: true });
  }, []);
  const name = isOpen ? 'Hide the bar' : 'Show the bar';
  return (
    <div className="studio-tools" style={{ display: 'contents' }}>
      <button
        ref={button}
        type="button"
        className="bar-tongue"
        aria-expanded={isOpen}
        aria-label={name}
        title={name}
        onClick={() => {
          change(isOpen ? 'game' : 'bar');
        }}
      >
        <ChevronDown aria-hidden size={14} />
      </button>
    </div>
  );
}
