import { useId, useState } from 'react';

/** Opens a match from a file on this computer. */
export function OpenFile({ onOpen }: { onOpen: (file: unknown) => void }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="open-file">
      <label htmlFor={id}>Open a file as a replay</label>{' '}
      <input
        id={id}
        type="file"
        accept=".json,application/json"
        onChange={({ target }) => {
          const file = target.files?.[0];
          if (!file) return;
          setError(null);
          void file.text().then((text) => {
            // The same file can be opened again after a change.
            target.value = '';
            try {
              onOpen(JSON.parse(text));
            } catch {
              setError(`"${file.name}" is not a saved match.`);
            }
          });
        }}
      />
      {error !== null && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
    </div>
  );
}

/** Gives the data to the browser as a file. */
export function download(name: string, content: object): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
