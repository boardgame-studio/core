import { useEffect, useMemo, useState } from 'react';
import { createGameApi, GameApiContext, readSettings } from './api/client.js';
import { App } from './app.js';
import { GameConnection } from './game/game-connection.js';
import { StudioHostContext, type StudioHost } from './host.js';

/** One game in the Studio. `id` is the one in its addresses, and does not change. */
export function GameView({ id, host }: { id: string; host: StudioHost }) {
  const api = useMemo(() => createGameApi(id), [id]);
  // The game has another origin than the Studio, so it cannot use the API of the server.
  const [connection] = useState(() => new GameConnection(location.port, id));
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
    <StudioHostContext value={host}>
      <GameApiContext value={api}>
        <App connection={connection} />
      </GameApiContext>
    </StudioHostContext>
  );
}
