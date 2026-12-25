import { SettingsView, TopBar } from '@boardgame-studio/studio-pages';
import { GAMES_PAGE } from '@boardgame-studio/studio-protocol';
import { useEffect } from 'react';
import { settingsApi } from '../api.js';
import { Link, SettingsLink } from '../navigation.js';

/** The settings of the local server, for all games. */
export function SettingsPage() {
  useEffect(() => {
    document.title = 'Settings - Boardgame Studio';
  }, []);
  return (
    <>
      <TopBar>
        <Link to={GAMES_PAGE}>Games</Link>
        <SettingsLink isCurrent />
      </TopBar>
      <main>
        <SettingsView api={settingsApi} />
      </main>
    </>
  );
}
