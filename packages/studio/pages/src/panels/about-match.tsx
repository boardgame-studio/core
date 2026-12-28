import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { Info } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { getPlayerName } from './players.js';

/** Says whose turn it is, or how the match ended. The seats over the game show it, and this reads it out. */
export function MatchStatus({ settings, match }: { settings: MatchSettings; match: MatchReport }) {
  const { revision, activePlayers, result } = match;
  const getName = (id: string) => getPlayerName(settings, match, id);
  const winners = result?.winners.map(getName) ?? [];
  return (
    <p role="status" className="only-read">
      {result === null
        ? `Move ${revision + 1}: ${activePlayers.map(getName).join(', ')}`
        : `Over after ${revision} moves. ${winners.length === 0 ? 'Nobody wins' : `Winner: ${winners.join(', ')}`}`}
    </p>
  );
}

/** A button for what does not change during the match: who plays, the seed and the options. */
export function AboutMatch({
  bots,
  settings,
  match,
}: {
  bots: GameInfo['bots'];
  settings: MatchSettings;
  match: MatchReport;
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const { options } = match.saved;
  const entries =
    typeof options === 'object' && options !== null && !Array.isArray(options)
      ? Object.entries(options)
      : [];
  return (
    <Popover.Root>
      <Popover.Trigger
        ref={setTrigger}
        type="button"
        className="tool icon-only"
        aria-label="About this match"
        title="About this match"
      >
        <Info aria-hidden size={18} />
      </Popover.Trigger>
      {/* `tools.css` has a style only for what is inside `studio-tools`. */}
      <Popover.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
        <Popover.Content className="about-match" align="start" sideOffset={6} collisionPadding={8}>
          <h2>About this match</h2>
          <dl>
            {settings.seats.map(({ name, bot }, index) => (
              <div key={index}>
                <dt>{name}</dt>
                <dd>
                  {bot === null
                    ? 'Person'
                    : `Computer: ${bots.find(({ id }) => id === bot)?.name ?? bot}`}
                </dd>
              </div>
            ))}
            <div>
              <dt>Seed</dt>
              <dd>
                <code>{settings.seed}</code>
              </dd>
            </div>
            {entries.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <code>{typeof value === 'string' ? value : JSON.stringify(value)}</code>
                </dd>
              </div>
            ))}
          </dl>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
