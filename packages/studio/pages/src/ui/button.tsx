'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn.js';
import { BOX, ICON, type Tone } from './tone.js';
import { Tooltip } from './tooltip.js';

const button = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border font-semibold whitespace-nowrap transition-[filter] hover:brightness-110 disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:brightness-100 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
  {
    variants: {
      look: {
        /** The one main action of a page, filled with the color of its purpose. */
        main: 'border-transparent text-on-fill',
        /** Every other action. `tone` colors its box and its icon. */
        plain: 'border-line bg-raised text-ink',
        ghost: 'border-transparent text-quiet hover:bg-raised hover:text-ink',
        /** It takes something away. */
        danger: 'border-bad/45 bg-bad/12 text-bad-ink',
      },
      size: {
        normal: 'min-h-11 px-4.5 text-[15px]',
        small: 'min-h-9 px-3 text-sm',
        icon: 'size-11 text-base',
      },
    },
    defaultVariants: { look: 'plain', size: 'normal' },
  },
);

const FILL: Readonly<Record<Tone, string>> = {
  make: 'bg-make',
  play: 'bg-play',
  test: 'bg-test',
  learn: 'bg-learn',
  ai: 'bg-ai',
  share: 'bg-share',
};

type Props = ComponentProps<'button'> &
  VariantProps<typeof button> & {
    /** What the action is for. Without it, a main action is white, and an icon grey. */
    tone?: Tone | undefined;
    asChild?: boolean;
    /**
     * Why the button cannot be used now, or nothing when it can. A tooltip says it, so the button stays
     * reachable with the pointer and the keyboard.
     */
    blocked?: string | null | undefined;
  };

/** `asChild` gives the look to its child instead, for a link that looks like a button. */
export function Button({ look, size, tone, asChild = false, blocked, className, ...props }: Props) {
  const color =
    look === 'main'
      ? tone
        ? FILL[tone]
        : 'bg-ink text-page'
      : look === 'danger'
        ? undefined
        : tone
          ? cn(ICON[tone], look !== 'ghost' && BOX[tone])
          : look !== 'ghost' && '[&_svg]:text-quiet';
  const classes = cn(button({ look, size }), color, className);
  if (blocked != null && !asChild) {
    return (
      <Tooltip text={blocked}>
        <button
          type="button"
          {...props}
          className={classes}
          disabled={false}
          aria-disabled
          onClick={(event) => {
            // Also keeps a form from being sent.
            event.preventDefault();
          }}
        />
      </Tooltip>
    );
  }
  return asChild ? (
    <Slot.Root className={classes} {...props} />
  ) : (
    <button type="button" className={classes} {...props} />
  );
}
