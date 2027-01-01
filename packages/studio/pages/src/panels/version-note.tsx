import type { PlayedBuild } from '../game/own-build.js';
import { Info } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { useState } from 'react';

/** An icon that tells, under the pointer or after a click, that a replay comes from other versions. */
export function VersionNote({
  warnings,
  isSame,
  played,
}: {
  warnings: readonly string[];
  /** Whether the rules still give the same match. */
  isSame: boolean;
  played: PlayedBuild | null;
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [isOpen, setOpen] = useState(false);
  const build = played?.isUsed ? played.version : null;
  if (warnings.length === 0 && build === null) return null;
  const title = build === null ? 'Recorded with another version' : `Plays with the build ${build}`;
  // The frame of the game takes the moves of the pointer, so the text cannot wait for them to close.
  return (
    <Tooltip.Provider delayDuration={150} disableHoverableContent>
      <Tooltip.Root open={isOpen} onOpenChange={setOpen}>
        <Tooltip.Trigger
          ref={setTrigger}
          type="button"
          className="tool icon-only version-note"
          aria-label={title}
          // A click would close it, but a finger has no other way to open it.
          onPointerDown={(event) => {
            event.preventDefault();
          }}
          onClick={(event) => {
            event.preventDefault();
            setOpen(true);
          }}
        >
          <Info aria-hidden size={18} />
        </Tooltip.Trigger>
        {/* `tools.css` has a style only for what is inside `studio-tools`. */}
        <Tooltip.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
          <Tooltip.Content className="tip" sideOffset={6} collisionPadding={8}>
            <b>{title}</b>
            {warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
            <p>
              {build !== null
                ? 'This match was recorded with that version, so the replay uses its build and not your files.'
                : isSame
                  ? 'The replay was checked: the rules of today give the same match, move by move.'
                  : 'The rules of today give another match. The message above says where it starts.'}
            </p>
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
