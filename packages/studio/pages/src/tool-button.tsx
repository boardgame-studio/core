import type { LucideIcon } from 'lucide-react';

/**
 * What a control does, as a color. `go` starts, `hold` stops for now, `step` goes one move back or
 * on, `again` starts over, and `leave` ends. The icon and the name say the same without the color.
 */
export type Tone = 'go' | 'hold' | 'step' | 'again' | 'leave';

/** A button with an icon and its name. Only the icon shows when the tools are collapsed. */
export function ToolButton({
  icon: Icon,
  name,
  tone,
  hint,
  isCollapsed,
  ...rest
}: {
  icon: LucideIcon;
  name: string;
  tone: Tone;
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
      className={isCollapsed ? 'tool icon-only' : 'tool'}
      data-tone={tone}
      aria-label={name}
      title={hint === undefined ? name : `${name}: ${hint}`}
      {...rest}
    >
      <Icon aria-hidden size={18} />
      {!isCollapsed && name}
    </button>
  );
}
