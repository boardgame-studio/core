import { ChartLine } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import type { AnalysisSection } from './analysis.js';

const keyOf = (game: string) => `bgs:graphs:${game}`;

/** The metrics that the designer wants to see in the replays of a game, or `null` without a choice. */
export function useGraphChoice(game: string): [string[] | null, (ids: string[]) => void] {
  const [kept, setKept] = useState<{ game: string; ids: string[] | null }>();
  const ids = kept?.game === game ? kept.ids : readChoice(game);
  return [
    ids,
    (next) => {
      setKept({ game, ids: next });
      localStorage.setItem(keyOf(game), JSON.stringify(next));
    },
  ];
}

function readChoice(game: string): string[] | null {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(keyOf(game)) ?? 'null');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : null;
  } catch {
    return null;
  }
}

/** Chooses which metrics have a graph. */
export function GraphChoice({
  sections,
  chosen,
  onChange,
}: {
  sections: readonly AnalysisSection[];
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  return (
    <Popover.Root>
      <Popover.Trigger ref={setTrigger} type="button" className="tool">
        <ChartLine aria-hidden size={18} />
        Graphs
      </Popover.Trigger>
      {/* `tools.css` has a style only for what is inside `studio-tools`. */}
      <Popover.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
        <Popover.Content
          className="graph-choice"
          aria-label="Graphs"
          align="start"
          sideOffset={6}
          collisionPadding={8}
        >
          {sections.map(({ title, rows }) => (
            <fieldset key={title}>
              <legend>{title}</legend>
              {rows.map(({ id, name, description }) => (
                <label key={id} title={description}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(id)}
                    onChange={({ target }) => {
                      const others = chosen.filter((one) => one !== id);
                      onChange(target.checked ? [...others, id] : others);
                    }}
                  />
                  {name}
                </label>
              ))}
            </fieldset>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
