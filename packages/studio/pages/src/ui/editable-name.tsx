'use client';

import { Pencil } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button } from './button.js';

/** A name that the designer can change in its place. Without one, `children` stand there. */
export function EditableName({
  name,
  label,
  onSave,
  children,
}: {
  name: string | null;
  /** What gets the name, such as `Name of this result`. */
  label: string;
  /** Gets an empty text when the name goes. Gives a problem, or `null`. */
  onSave: (name: string) => Promise<string | null>;
  /** What stands there without a name. */
  children: ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const close = () => {
    setDraft(null);
    setProblem(null);
  };
  if (draft === null) {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5">
        <span className="min-w-0 wrap-anywhere">{name ?? children}</span>
        <Button
          size="small"
          look="ghost"
          aria-label={name === null ? 'Give it a name' : 'Change the name'}
          title={name === null ? 'Give it a name' : 'Change the name'}
          onClick={() => {
            setDraft(name ?? '');
          }}
        >
          <Pencil aria-hidden />
        </Button>
      </span>
    );
  }
  return (
    <form
      className="grid gap-1.5 text-base font-normal"
      onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        void onSave(draft.trim()).then((found) => {
          setBusy(false);
          if (found === null) close();
          else setProblem(found);
        });
      }}
    >
      <span className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          autoFocus
          aria-label={label}
          aria-describedby={problem === null ? undefined : id}
          maxLength={80}
          placeholder="Such as: cheaper cards"
          className="min-h-9 w-72 max-w-full rounded-lg border border-edge bg-surface px-3 text-[15px] text-ink placeholder:text-quiet"
          value={draft}
          onChange={({ target }) => {
            setDraft(target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        />
        <Button type="submit" size="small" disabled={isBusy}>
          Save
        </Button>
        <Button size="small" look="ghost" onClick={close}>
          Cancel
        </Button>
      </span>
      {problem !== null && (
        <span id={id} role="alert" className="text-sm text-bad-ink">
          {problem}
        </span>
      )}
    </form>
  );
}
