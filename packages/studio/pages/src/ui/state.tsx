import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from './cn.js';

/** Instead of content: nothing here yet, something failed, or no such page. */
export function State({
  icon: Icon,
  title,
  children,
  action,
  failed = false,
  page = false,
}: {
  icon: LucideIcon;
  title: string;
  /** What it means, and what to do next. */
  children?: ReactNode;
  action?: ReactNode;
  failed?: boolean;
  /** When it is all of the page, its title is the page's heading. */
  page?: boolean;
}) {
  const Title = page ? 'h1' : 'h2';
  return (
    <div
      role={failed ? 'alert' : undefined}
      className={cn(
        'mx-auto grid w-full justify-items-center gap-3 px-6 text-center',
        page ? 'max-w-lg py-24' : 'rounded-xl border border-dashed border-line py-10',
      )}
    >
      <Icon aria-hidden className={cn('size-8', failed ? 'text-bad-ink' : 'text-quiet')} />
      <Title className={page ? 'text-3xl' : 'text-lg'}>{title}</Title>
      {children !== undefined && <div className="max-w-[46ch] text-quiet">{children}</div>}
      {action !== undefined && (
        <div className="mt-2 flex flex-wrap justify-center gap-2.5">{action}</div>
      )}
    </div>
  );
}

/** The shape of something that is on its way, in the size that it will have. For a `Loading`. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-raised', className)} />;
}

/** Tells a screen reader what loads, while the eye sees the shapes. */
export function Loading({
  label = 'Loading…',
  className,
  children,
}: {
  label?: string;
  className?: string;
  /** `Skeleton`s, so that the page does not jump when the real thing comes. */
  children: ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
