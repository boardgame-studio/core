import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useState } from 'react';
import { JsonTree } from '../inspect/json-tree.js';
import { PlayerSelect } from './player-select.js';

/** Shows exactly what the game tells one player. */
export function ViewPanel({ settings, match }: { settings: MatchSettings; match: MatchReport }) {
  const { views, before, viewer } = match;
  /** Until somebody chooses, it is the player whose picture is on the screen. */
  const [choice, setChoice] = useState<string | null>(null);
  const player = choice !== null && choice in views ? choice : viewer;
  return (
    <>
      <PlayerSelect
        label="Player"
        settings={settings}
        match={match}
        players={Object.keys(views)}
        value={player}
        onChange={setChoice}
      />
      <JsonTree
        key={player}
        label="View of the player"
        value={views[player]}
        before={before && { value: before.views[player] }}
      />
    </>
  );
}
