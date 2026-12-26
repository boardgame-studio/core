import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { Select } from '../select.js';

/** The renderers of a game that the Studio can run. The first one is the default. */
export function listBrowserRenderers({ renderers }: Pick<GameInfo, 'renderers'>): string[] {
  return renderers.filter(({ kind }) => kind === 'browser').map(({ name }) => name);
}

/**
 * Chooses one of the renderers of the game. It shows nothing for a game with one renderer or none.
 * `null` is the default.
 */
export function RendererSelect({
  game,
  value,
  onChange,
}: {
  game: Pick<GameInfo, 'renderers'>;
  value: string | null;
  onChange: (renderer: string | null) => void;
}) {
  const [first, ...others] = listBrowserRenderers(game);
  if (first === undefined || others.length === 0) return null;
  return (
    <label>
      Renderer{' '}
      <Select
        label="Renderer"
        value={value ?? first}
        options={[first, ...others].map((name) => ({ value: name, label: name }))}
        onChange={(next) => {
          onChange(next === first ? null : next);
        }}
      />
    </label>
  );
}
