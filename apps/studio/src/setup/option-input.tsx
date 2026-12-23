import { useId, useState } from 'react';
import type { OptionField } from '@boardgame-studio/studio-protocol';

/** One option of the game. */
export function OptionInput({
  field,
  value,
  onChange,
}: {
  field: OptionField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = useId();
  const text = typeof value === 'string' || typeof value === 'number' ? `${value}` : '';
  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      {field.kind === 'number' && (
        <input
          id={id}
          type="number"
          required
          min={field.min}
          max={field.max}
          step={field.isInteger ? 1 : 'any'}
          value={text}
          onChange={({ target }) => {
            onChange(target.value === '' ? undefined : target.valueAsNumber);
          }}
        />
      )}
      {field.kind === 'text' && (
        <input
          id={id}
          value={text}
          onChange={({ target }) => {
            onChange(target.value);
          }}
        />
      )}
      {field.kind === 'switch' && (
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          onChange={({ target }) => {
            onChange(target.checked);
          }}
        />
      )}
      {field.kind === 'choice' && (
        <select
          id={id}
          required
          value={text}
          onChange={({ target }) => {
            onChange(target.value);
          }}
        >
          {text === '' && <option value="" />}
          {field.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      )}
      {field.description !== null && <span className="hint">{field.description}</span>}
    </div>
  );
}

/** For options that are too complex for single inputs. */
export function JsonOptions({
  value,
  onChange,
}: {
  value: unknown;
  /** Receives `null` while the text is not valid. */
  onChange: (value: object | null) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const isValid = parseObject(text) !== null;
  return (
    <div className="field wide">
      <label htmlFor={id}>Options as JSON</label>
      <textarea
        id={id}
        rows={6}
        spellCheck={false}
        value={text}
        aria-invalid={!isValid}
        onChange={({ target }) => {
          setText(target.value);
          onChange(parseObject(target.value));
        }}
      />
      {!isValid && <span className="problem">This is not a JSON object.</span>}
    </div>
  );
}

function parseObject(text: string): object | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
