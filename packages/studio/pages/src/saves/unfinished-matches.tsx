import type { GameInfo } from '@boardgame-studio/studio-protocol';
import type { SaveKey } from '../api/client.js';
import { MatchList } from './match-list.js';
import { useMatches } from './use-matches.js';

/** The matches without an end: playtests that the designer left, and saved positions. */
export function UnfinishedMatches({
  bots,
  version,
  onContinue,
}: {
  bots: GameInfo['bots'];
  /** Another number loads the list again. */
  version: number;
  onContinue: (file: unknown, playtest?: SaveKey) => void;
}) {
  const { matches, error, open, remove, measure } = useMatches(version);
  const unfinished = matches?.filter(({ winners }) => winners === null) ?? [];
  if (unfinished.length === 0 && error === null) return null;
  return (
    <section className="card saves" aria-label="Unfinished matches">
      <h3>Continue a match</h3>
      {error !== null && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <MatchList
        matches={unfinished}
        bots={bots}
        action="Continue"
        onOpen={(match) => {
          open(match, onContinue);
        }}
        onDelete={remove}
        measure={measure}
      />
    </section>
  );
}
