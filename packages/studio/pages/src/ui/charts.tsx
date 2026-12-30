import { cn } from './cn.js';

/**
 * Amounts beside each other. Every bar has its number as text, so the bars only help the eye and
 * a screen reader hears a list. One color, for one kind of amount.
 */
export function Bars({
  items,
  format = String,
  color = 'bg-learn',
}: {
  items: { name: string; value: number; note?: string }[];
  format?: (value: number) => string;
  color?: string;
}) {
  const most = Math.max(...items.map((item) => item.value), 0);
  return (
    <ul className="grid gap-2.5 text-[15px]">
      {items.map(({ name, value, note }) => (
        <li
          key={name}
          title={`${name}: ${format(value)}${note === undefined ? '' : `, ${note}`}`}
          className="grid grid-cols-[minmax(0,6.5rem)_1fr_auto] items-center gap-3"
        >
          <span className="truncate text-quiet">{name}</span>
          <span aria-hidden className="h-3.5 border-l border-quiet/60">
            <span
              className={cn('block h-full rounded-r-sm', color)}
              style={{ width: most === 0 ? 0 : `max(${(value / most) * 100}%, 2px)` }}
            />
          </span>
          <span className="min-w-8 text-right font-semibold tabular-nums">{format(value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** How a whole divides. The names and numbers below it say the same as the colors. */
export function Shares({ parts }: { parts: { name: string; value: number; color: string }[] }) {
  return (
    <div className="grid gap-3">
      <div aria-hidden className="flex h-5 gap-0.5">
        {parts
          .filter((part) => part.value > 0)
          .map(({ name, value, color }) => (
            <span
              key={name}
              title={`${name}: ${value}`}
              className={cn('min-w-1 first:rounded-l-sm last:rounded-r-sm', color)}
              style={{ flexGrow: value }}
            />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[15px]">
        {parts.map(({ name, value, color }) => (
          <li key={name} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 rounded-sm', color)} />
            <span className="text-quiet">{name}</span>
            <span className="font-semibold tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
