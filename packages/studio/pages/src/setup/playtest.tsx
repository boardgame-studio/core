import type { GameInfo, MatchSettings } from '@boardgame-studio/studio-protocol';
import type { SaveKey } from '../api/client.js';
import { UnfinishedMatches } from '../saves/unfinished-matches.js';
import { LoadingGame } from '@boardgame-studio/design-system/loading-game';
import { MatchSetup } from './match-setup.js';
import { createTutorialSettings } from './settings.js';

/** What the designer sees before a match, as on the page Playtest of the platform's site. */
export function Playtest({
  name,
  game,
  gameKey,
  isBundle,
  refusal,
  renderer,
  onRenderer,
  onStart,
  onContinue,
  onLearn,
  written,
}: {
  name: string;
  /** `null` until the page of the game says what it needs. */
  game: GameInfo | null;
  /** The local key of the game, under which the settings are kept. */
  gameKey: string;
  /** Says that the Studio has opened a bundle and no game folder, so there is no choice of builds. */
  isBundle: boolean;
  refusal: string | null;
  renderer: string | null;
  onRenderer: (renderer: string | null) => void;
  onStart: (settings: MatchSettings) => void;
  /** Without a playtest to go on in, the match gets a new one. */
  onContinue: (file: unknown, playtest?: SaveKey) => void;
  onLearn: (settings: MatchSettings) => void;
  /** Grows with each playtest that was kept. */
  written: number;
}) {
  // As the picture before it, in the middle, so that nothing jumps.
  if (!game) return <LoadingGame label="Loading the game…" />;
  const lessons = createTutorialSettings(game);
  return (
    <div className="playtest">
      <div className="intro">
        <h2>Playtest</h2>
        <p>Try the game as a real match runs it: against bots, or with you in every seat.</p>
      </div>
      <MatchSetup
        key={JSON.stringify(game)}
        game={game}
        gameKey={gameKey}
        isBundle={isBundle}
        refusal={refusal}
        renderer={renderer}
        onRenderer={onRenderer}
        onStart={onStart}
      />
      <UnfinishedMatches bots={game.bots} version={written} onContinue={onContinue} />
      {lessons && (
        <section className="card learn">
          <h3>New to {name}?</h3>
          <p>Learn the rules one by one, while you play.</p>
          <button
            type="button"
            onClick={() => {
              onLearn(lessons);
            }}
          >
            Learn to play
          </button>
        </section>
      )}
    </div>
  );
}
