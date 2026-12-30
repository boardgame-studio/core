'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => undefined;

/** Writes moments in the reader's own time zone. The server does not know it, and says them in UTC. */
export function useTimeText(withTime = false): (at: number) => string {
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const format = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
    ...(here ? {} : { timeZone: 'UTC' }),
  });
  return (at) => format.format(at);
}

/** A moment, as `useTimeText` writes it. */
export function Time({
  at,
  withTime = false,
  className,
}: {
  at: number;
  withTime?: boolean;
  className?: string;
}) {
  const textOf = useTimeText(withTime);
  return (
    <time dateTime={new Date(at).toISOString()} className={className}>
      {textOf(at)}
    </time>
  );
}
