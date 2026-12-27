import { getBuildId } from '@boardgame-studio/studio-protocol';
import { useEffect, useMemo, useState } from 'react';
import { createGameApi, GameApiContext, readSettings } from './api/client.js';
import { App } from './app.js';
import { BuildChoiceContext, useBuilds, type BuildChoice } from './builds.js';
import { GameConnection, type Shelf } from './game/game-connection.js';
import { StudioHostContext, type StudioHost } from './host.js';
import { followStore } from './sound/volumes.js';

/** One game in the Studio. `id` is the one in its addresses, and does not change. */
export function GameView({ id, host }: { id: string; host: StudioHost }) {
  const { builds, refresh } = useBuilds(id);
  const [chosen, choose] = useState<string | null>(null);
  const choice = useMemo(
    (): BuildChoice => ({ builds, chosen, choose, refresh }),
    [builds, chosen, refresh],
  );
  const { sound } = host;
  useEffect(() => (sound ? followStore(sound) : undefined), [sound]);
  const [shelf] = useState<Shelf>(() => ({ waiting: null }));
  // A new build of the same version is another game to load.
  const builtAt = builds.find(({ version }) => version === chosen)?.builtAt;
  return (
    <StudioHostContext value={host}>
      <BuildChoiceContext value={choice}>
        <PlayedGame key={`${chosen ?? ''} ${builtAt ?? ''}`} id={id} build={chosen} shelf={shelf} />
      </BuildChoiceContext>
    </StudioHostContext>
  );
}

/** The files of the game as they are now, or one of its builds. */
function PlayedGame({ id, build, shelf }: { id: string; build: string | null; shelf: Shelf }) {
  const played = build === null ? id : getBuildId(id, build);
  const api = useMemo(() => createGameApi(id, played), [id, played]);
  // The game has another origin than the Studio, so it cannot use the API of the server.
  const [connection] = useState(() => new GameConnection(location.port, id, played, shelf));
  useEffect(() => {
    // Without the settings, the game page uses its default limit.
    readSettings().then(
      ({ settings }) => {
        connection.setBotTimeLimit(settings.botTimeLimit);
      },
      () => undefined,
    );
  }, [connection]);
  return (
    <GameApiContext value={api}>
      <App connection={connection} />
    </GameApiContext>
  );
}
