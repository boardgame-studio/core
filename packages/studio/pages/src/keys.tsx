/** The keys that lead somewhere, as text such as `⌘1`, and for `aria-keyshortcuts` such as `Meta+1`. */
export interface Shortcut {
  readonly text: string;
  readonly keys: string;
}

/**
 * Shows or hides the keys of all shortcuts on the page. Call it while the command key is held, which a
 * page does not hear when the focus is in a game: only the program around it does.
 */
export function showKeys(areShown: boolean): void {
  document.documentElement.toggleAttribute('data-keys', areShown);
}

/** The keys of what it stands in, while `showKeys` shows them. */
export const Keys = ({ of }: { of: Shortcut | undefined }) =>
  of && (
    <kbd aria-hidden className="keys">
      {of.text}
    </kbd>
  );
