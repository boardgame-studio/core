import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { useId, useState } from 'react';
import { MatchList } from './match-list.js';
import { OpenFile } from './open-file.js';
import { useMatches } from './use-matches.js';

const ALL = '';

/** All matches in files, finished or not, to watch them again. */
export function Replays({
  bots,
  version,
  refusal,
  onWatch,
}: {
  bots: GameInfo['bots'];
  /** Another number loads the list again. */
  version: number;
  /** Why the last match could not open, or `null`. */
  refusal: string | null;
  onWatch: (file: unknown) => void;
}) {
  const id = useId();
  const { matches, error, open, remove } = useMatches(version);
  const [chosen, setChosen] = useState(ALL);
  const versions = [...new Set(matches?.map((match) => match.version))].sort((a, b) =>
    b.localeCompare(a, 'en', { numeric: true }),
  );
  // The last match of a version can be gone.
  const build = versions.includes(chosen) ? chosen : ALL;
  const shown = matches?.filter((match) => build === ALL || match.version === build) ?? [];
  const problem = error ?? refusal;
  return (
    <section className="replays saves" aria-label="Replays">
      <div className="intro">
        <h2>Replays</h2>
        <p>Watch a playtest or a saved match again, move by move.</p>
      </div>
      {problem !== null && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <div className="card">
        {matches?.length === 0 && (
          <p className="hint">None yet. Each playtest is here as soon as somebody has moved.</p>
        )}
        {versions.length > 0 && (
          <div className="field">
            <label htmlFor={id}>Filter by build</label>
            <select
              id={id}
              value={build}
              onChange={({ target }) => {
                setChosen(target.value);
              }}
            >
              <option value={ALL}>All builds</option>
              {versions.map((version) => (
                <option key={version}>{version}</option>
              ))}
            </select>
          </div>
        )}
        <MatchList
          matches={shown}
          bots={bots}
          action="Watch"
          onOpen={(match) => {
            open(match, onWatch);
          }}
          onDelete={remove}
        />
      </div>
      <div className="card">
        <OpenFile onOpen={onWatch} />
      </div>
    </section>
  );
}
