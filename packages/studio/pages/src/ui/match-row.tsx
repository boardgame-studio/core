'use client';

import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { duration, plural } from './words.js';
import { Time } from './time.js';
import { cn } from './cn.js';

/**
 * A match in a list. It opens to show more, and looks the same for a playtest and for a match of the
 * released game, here and in the Studio.
 */
export function MatchRow({
  at,
  badges,
  line,
  select,
  actions,
  onOpen,
  children,
}: {
  at: number;
  badges: ReactNode;
  line: string;
  /** Its `SelectBox`, in a list where several can be selected. */
  select?: ReactNode;
  actions: ReactNode;
  onOpen?: () => void;
  /** Shown while the row is open. */
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-line py-3">
      {select}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className="flex min-w-0 grow basis-60 cursor-pointer items-start gap-2 rounded-md text-left"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        <ChevronRight
          aria-hidden
          className={cn('mt-0.5 size-5 shrink-0 text-quiet', open && 'rotate-90')}
        />
        <span className="grid min-w-0 gap-1">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Time at={at} withTime className="font-semibold" />
            {badges}
          </span>
          <span className="text-[15px] wrap-anywhere text-quiet">{line}</span>
        </span>
      </button>
      <div className="flex gap-2">{actions}</div>
      <div id={id} hidden={!open} className="min-w-0 basis-full pt-1 pb-2 sm:pl-7">
        {open && children}
      </div>
    </li>
  );
}

/** Such as "Build 1.2.0, Ana, Easy (bot), 31 moves in 4 min. Won by Ana". */
export function describeMatch({
  build,
  players,
  moves,
  winners,
  tookMs,
}: {
  build: string;
  players: string[];
  /** `null` while nobody has counted them. */
  moves: number | null;
  /** The names, or `null` when the match has no result. */
  winners: string[] | null;
  tookMs?: number;
}): string {
  const took = tookMs === undefined ? '' : ` in ${duration(tookMs)}`;
  const parts = [`Build ${build}`, ...players];
  if (moves !== null) parts.push(`${plural(moves, 'move')}${took}`);
  const line = parts.join(', ');
  if (winners === null) return line;
  return `${line}. ${winners.length > 0 ? `Won by ${winners.join(' and ')}` : 'No winner'}`;
}
