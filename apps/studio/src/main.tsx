import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.js';
import { GameConnection } from './game/game-connection.js';
import './style.css';

const root = document.querySelector('#root');
if (!root) throw new Error('The page has no #root.');

// The game has another origin than the Studio, so it cannot use the API of the server.
const connection = new GameConnection(`http://127.0.0.1:${location.port}`);
createRoot(root).render(
  <StrictMode>
    <App connection={connection} />
  </StrictMode>,
);
