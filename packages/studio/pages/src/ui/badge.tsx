import type { ComponentProps } from 'react';
import { cn } from './cn.js';
import { TINT, toneOf, type Tone } from './tone.js';

/** A short fact about something. `tone` is its purpose, and `isBad` says that it failed. */
export function Badge({
  tone,
  isBad = false,
  className,
  ...props
}: ComponentProps<'span'> & { tone?: Tone | undefined; isBad?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md bg-raised px-2.5 py-0.5 text-[13px] leading-5 font-semibold whitespace-nowrap text-ink [&_svg]:size-3.5',
        tone && TINT[tone],
        isBad && 'bg-bad/16 text-bad-ink',
        className,
      )}
      {...props}
    />
  );
}

/** A tag of a game, always in the same color. */
export function Tag({ children }: { children: string }) {
  return <Badge tone={toneOf(children)}>{children}</Badge>;
}
