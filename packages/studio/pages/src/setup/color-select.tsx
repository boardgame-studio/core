import type { PieceColor } from '@boardgame-studio/sdk';

const FREE = '';

/** Chooses the color of one seat. A color of another seat shows who has it, and cannot be chosen. */
export function ColorSelect({
  label,
  colors,
  chosen,
  ownerOf,
  onChoose,
}: {
  label: string;
  colors: readonly PieceColor[];
  /** The ID of the color, or `null` for one that is free at the start. */
  chosen: string | null;
  /** The name of the other seat that has the color, or `null`. */
  ownerOf: (id: string) => string | null;
  onChoose: (id: string | null) => void;
}) {
  const color = colors.find(({ id }) => id === chosen);
  return (
    <span className="color-select">
      <span aria-hidden="true" style={{ background: color?.value ?? 'transparent' }} />
      <select
        aria-label={label}
        value={chosen ?? FREE}
        onChange={({ target }) => {
          onChoose(target.value === FREE ? null : target.value);
        }}
      >
        <option value={FREE}>Any color</option>
        {colors.map(({ id, name }) => {
          const owner = ownerOf(id);
          return (
            <option key={id} value={id} disabled={owner !== null}>
              {owner === null ? name : `${name} (${owner})`}
            </option>
          );
        })}
      </select>
    </span>
  );
}
