import { useState } from 'react';

/** Deletes something with the second click. */
export function DeleteButton({ name, onDelete }: { name: string; onDelete: () => void }) {
  const [isSure, setSure] = useState(false);
  return (
    <button
      type="button"
      className="danger"
      aria-label={isSure ? `Really delete ${name}` : `Delete ${name}`}
      onBlur={() => {
        setSure(false);
      }}
      onClick={() => {
        setSure(!isSure);
        if (isSure) onDelete();
      }}
    >
      {isSure ? 'Really delete?' : 'Delete'}
    </button>
  );
}
