import { GameView, type StudioHost } from '@boardgame-studio/studio-pages';
import { GAMES_PAGE, readGamePage, SETTINGS_PAGE } from '@boardgame-studio/studio-protocol';
import '@boardgame-studio/studio-pages/style.css';
import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { GamesPage } from './games/games-page.js';
import { getPath, Link, SettingsLink, subscribeToPath } from './navigation.js';
import { SettingsPage } from './settings/settings-page.js';
import './style.css';

const root = document.querySelector('#root');
if (!root) throw new Error('The page has no #root.');

const host: StudioHost = {
  gamesLink: <Link to={GAMES_PAGE}>All games</Link>,
  settingsLink: <SettingsLink />,
};

/** The Studio stays loaded, and shows the list of games or one game. */
function Studio() {
  const path = useSyncExternalStore(subscribeToPath, getPath);
  if (path === SETTINGS_PAGE) return <SettingsPage />;
  const id = readGamePage(path);
  return id === null ? <GamesPage /> : <GameView key={id} id={id} host={host} />;
}

createRoot(root).render(
  <StrictMode>
    <Studio />
  </StrictMode>,
);
