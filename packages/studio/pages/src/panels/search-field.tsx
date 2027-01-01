import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { suggest, type Suggestion } from './query.js';
import type { TimelineEntry } from './timeline.js';

/** The text of a search, with suggestions from the match: its fields, its types and their values. */
export function SearchField({
  entries,
  types,
  names,
  text,
  onChange,
}: {
  entries: readonly TimelineEntry[];
  /** The chosen types. The suggestions come only from them. */
  types: readonly string[];
  /** The names of the players, by their IDs. */
  names: Readonly<Record<string, string>>;
  text: string;
  onChange: (text: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isOpen, setOpen] = useState(false);
  /** The suggestion that the arrow keys chose, or -1. */
  const [at, setAt] = useState(-1);
  const { from, all } = isOpen ? suggest(entries, text, types, names) : { from: 0, all: [] };
  const current = all[at];

  const open = () => {
    setOpen(true);
    setAt(-1);
  };
  const pick = ({ text: own, goesOn }: Suggestion) => {
    onChange(text.slice(0, from) + own);
    setOpen(goesOn);
    setAt(-1);
    input.current?.focus();
  };
  const handleKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        open();
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // Beyond the last one is the text itself again.
      const places = all.length + 1;
      setAt(((at + 1 + step + places) % places) - 1);
    } else if (event.key === 'Enter') {
      if (current) pick(current);
      else setOpen(false);
    } else if (event.key === 'Tab' && current) {
      event.preventDefault();
      pick(current);
    } else if (event.key === 'Escape' && all.length > 0) {
      // Else the browser clears the field.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };
  return (
    <div className="search-field">
      <input
        ref={input}
        type="search"
        aria-label="Search the moves"
        aria-autocomplete="list"
        aria-controls={all.length > 0 ? id : undefined}
        aria-activedescendant={current ? `${id}-${String(at)}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Words, or a field: value"
        value={text}
        onChange={({ target }) => {
          onChange(target.value);
          open();
        }}
        onClick={open}
        onKeyDown={handleKey}
        onBlur={() => {
          setOpen(false);
        }}
      />
      {all.length > 0 && (
        <ul id={id} role="listbox" aria-label="Suggestions" className="suggestions">
          {all.map((own, index) => (
            <li
              key={own.text}
              id={`${id}-${String(index)}`}
              role="option"
              aria-selected={index === at}
              // The field keeps the focus.
              onPointerDown={(event) => {
                event.preventDefault();
              }}
              onClick={() => {
                pick(own);
              }}
            >
              <span className="name">
                {own.text}
                {own.hint !== '' && <small> {own.hint}</small>}
              </span>
              <span className="count" title={`In ${String(own.count)} moves`}>
                {own.count}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
