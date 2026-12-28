import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn.js';
import { ICON, type Tone } from './tone.js';

const button = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border font-semibold whitespace-nowrap transition-[filter] hover:brightness-110 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
  {
    variants: {
      look: {
        /** The one main action of a page, filled with the color of its purpose. */
        main: 'border-transparent text-on-fill',
        /** Every other action. Its purpose is only on the icon. */
        plain: 'border-line bg-raised text-ink',
        ghost: 'border-transparent text-quiet hover:bg-raised hover:text-ink',
        /** It takes something away. */
        danger: 'border-line bg-raised text-bad-ink',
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
  };

/** `asChild` gives the look to its child instead, for a link that looks like a button. */
export function Button({ look, size, tone, asChild = false, className, ...props }: Props) {
  const color =
    look === 'main'
      ? tone
        ? FILL[tone]
        : 'bg-ink text-page'
      : look === 'danger' || look === 'ghost'
        ? undefined
        : tone
          ? ICON[tone]
          : '[&_svg]:text-quiet';
  const classes = cn(button({ look, size }), color, className);
  return asChild ? (
    <Slot.Root className={classes} {...props} />
  ) : (
    <button type="button" className={classes} {...props} />
  );
}
