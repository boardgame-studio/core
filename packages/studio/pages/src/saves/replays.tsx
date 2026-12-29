import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { useId, useState } from 'react';
import { MatchList } from './match-list.js';
import { OpenFile } from './open-file.js';
import { useMatches, type KeptMatch } from './use-matches.js';
import { useHost, type HostSimulations } from '../host.js';
import { Select } from '../select.js';

const ALL = '';
/** The filter stays while the designer watches one of them, or is on another page. */
const FILTER = 'bgs:replays:build';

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
  /** `match` is not there for a file from another place. */
  onWatch: (file: unknown, match?: KeptMatch) => void;
}) {
  const id = useId();
  const { simulations } = useHost();
  const { matches, error, open, remove, measure } = useMatches(version);
  const [chosen, setChosen] = useState(() => sessionStorage.getItem(FILTER) ?? ALL);
  const versions = [...new Set(matches?.map((match) => match.version))].sort((a, b) =>
    b.localeCompare(a, 'en', { numeric: true }),
  );
  // The last match of a version can be gone.
  const build = versions.includes(chosen) ? chosen : ALL;
  const shown = matches?.filter((match) => build === ALL || match.version === build) ?? [];
  const problem = error ?? refusal;
  return (
    <section className="replays" aria-label="Replays">
      <div className="intro">
        <h2>Replays</h2>
        <p>
          {simulations
            ? 'Watch a playtest, a saved match or a match of a simulation again, move by move.'
            : 'Watch a playtest or a saved match again, move by move.'}
        </p>
      </div>
      {simulations && <Views simulations={simulations} />}
      {problem !== null && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      {simulations?.isShown ? (
        simulations.content
      ) : (
        <>
          <div className="card saves">
            {matches?.length === 0 && (
              <p className="hint">None yet. Each playtest is here as soon as somebody has moved.</p>
            )}
            {versions.length > 0 && (
              <div className="field">
                <label htmlFor={id}>Filter by build</label>
                <Select
                  id={id}
                  value={build}
                  options={[
                    { value: ALL, label: 'All builds' },
                    ...versions.map((version) => ({ value: version, label: version })),
                  ]}
                  onChange={(next) => {
                    sessionStorage.setItem(FILTER, next);
                    setChosen(next);
                  }}
                />
              </div>
            )}
            <MatchList
              matches={shown}
              bots={bots}
              action="Watch"
              onOpen={(match) => {
                open(match, (file) => {
                  onWatch(file, match);
                });
              }}
              onDelete={remove}
              measure={measure}
            />
          </div>
          <div className="card">
            <OpenFile
              onOpen={(file) => {
                onWatch(file);
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}

/** Chooses between the matches of people and those of simulations. */
function Views({ simulations: { isShown, onShow } }: { simulations: HostSimulations }) {
  const views = [
    { title: 'Playtests', simulated: false },
    { title: 'Simulations', simulated: true },
  ];
  return (
    <div className="views" role="group" aria-label="Which matches">
      {views.map(({ title, simulated }) => (
        <button
          key={title}
          type="button"
          aria-pressed={isShown === simulated}
          onClick={() => {
            onShow(simulated);
          }}
        >
          {title}
        </button>
      ))}
    </div>
  );
}
