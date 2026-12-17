import { GAMES_PAGE } from '@boardgame-studio/studio-protocol';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.js';
import { GameConnection } from './game/game-connection.js';
import { GamesPage } from './games/games-page.js';
import './style.css';

const root = document.querySelector('#root');
if (!root) throw new Error('The page has no #root.');

createRoot(root).render(
  <StrictMode>
    {location.pathname === GAMES_PAGE ? (
      <GamesPage />
    ) : (
      // The game has another origin than the Studio, so it cannot use the API of the server.
      <App connection={new GameConnection(location.port)} />
    )}
  </StrictMode>,
);
