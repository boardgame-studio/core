import { useEffect, useMemo, useState } from 'react';
import { createGameApi, GameApiContext, settingsApi } from './api/client.js';
import { App } from './app.js';
import { GameConnection } from './game/game-connection.js';

/** One game in the Studio. */
export function GameView({ id }: { id: string }) {
  const api = useMemo(() => createGameApi(id), [id]);
  // The game has another origin than the Studio, so it cannot use the API of the server.
  const [connection] = useState(() => new GameConnection(location.port, id));
  useEffect(() => {
    // Without the settings, the game page uses its default limit.
    settingsApi.read().then(
      ({ settings }) => {
        connection.setAgentTimeLimit(settings.agentTimeLimit);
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
