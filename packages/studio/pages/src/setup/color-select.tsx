import type { PieceColor } from '@boardgame-studio/sdk';
import { Select } from '../select.js';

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
      <Select
        label={label}
        value={chosen ?? FREE}
        options={[
          { value: FREE, label: 'Any color' },
          ...colors.map(({ id, name }) => {
            const owner = ownerOf(id);
            return {
              value: id,
              label: owner === null ? name : `${name} (${owner})`,
              isDisabled: owner !== null,
            };
          }),
        ]}
        onChange={(next) => {
          onChoose(next === FREE ? null : next);
        }}
      />
    </span>
  );
}
