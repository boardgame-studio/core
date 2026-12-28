import type { ComponentProps, CSSProperties } from 'react';
import { cn } from './cn.js';
import type { Tone } from './tone.js';

/** A card for something that runs: a light goes around its border. Say with words what it is. */
export function Running({
  tone,
  className,
  style,
  ...props
}: ComponentProps<'section'> & { tone: Tone }) {
  return (
    <section
      className={cn('running rounded-xl p-5', className)}
      style={{ '--tone': `var(--${tone})`, ...style } as CSSProperties}
      {...props}
    />
  );
}
