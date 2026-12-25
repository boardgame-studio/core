import type { GameInfo } from '@boardgame-studio/studio-protocol';

/** The renderers of a game that the Studio can run. The first one is the default. */
export function listBrowserRenderers({ renderers }: GameInfo): string[] {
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
  game: GameInfo;
  value: string | null;
  onChange: (renderer: string | null) => void;
}) {
  const [first, ...others] = listBrowserRenderers(game);
  if (first === undefined || others.length === 0) return null;
  return (
    <label>
      Renderer{' '}
      <select
        value={value ?? first}
        onChange={({ target }) => {
          onChange(target.value === first ? null : target.value);
        }}
      >
        {[first, ...others].map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
