import type { LucideIcon } from 'lucide-react';

/**
 * `main` is the one control that stands out, and `danger` ends something. The tools have no other
 * color, because the game beside them has the attention.
 */
export type ToolLook = 'main' | 'danger';

/** A button with an icon and its name. Only the icon shows when the tools are collapsed. */
export function ToolButton({
  icon: Icon,
  name,
  look,
  hint,
  isCollapsed,
  ...rest
}: {
  icon: LucideIcon;
  name: string;
  look?: ToolLook;
  /** What it does, when the name does not say it. */
  hint?: string;
  isCollapsed: boolean;
  disabled?: boolean;
  'aria-pressed'?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={['tool', isCollapsed && 'icon-only', look].filter(Boolean).join(' ')}
      aria-label={name}
      title={hint === undefined ? name : `${name}: ${hint}`}
      {...rest}
    >
      <Icon aria-hidden size={18} />
      {!isCollapsed && name}
    </button>
  );
}
