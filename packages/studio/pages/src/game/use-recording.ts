import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useBuildChoice } from '../builds.js';
import type { HostRecording } from '../host.js';
import { readMatchFile } from '../saves/match-file.js';
import type { GameConnection } from './game-connection.js';

/** A match of the program around the pages, or a kept one. */
type Recording = Pick<HostRecording, 'file' | 'onEnd'> & { readonly version: string | null };

/**
 * Opens a recorded match, as soon as its build has loaded, and says
 * when the designer has left it.
 */
export function useRecording(connection: GameConnection, recording: Recording | undefined): void {
  const { played } = useBuildChoice();
  const { game, match, settings } = useSyncExternalStore(connection.subscribe, connection.getState);
  const isReplay = Boolean(match?.replay);
  /** The page has loaded again, such as after a change of a file, and the replay comes back. */
  const isReopening = settings !== null && match === null;
  const opened = useRef<Recording | null>(null);
  /** Whether the opened one was on the screen. Before that, there is nothing to leave. */
  const wasShown = useRef(false);
  useEffect(() => {
    if (recording) {
      if (played !== recording.version) {
        // Another build comes, with a page of its own.
        connection.setAside();
        return;
      }
      if (!game || opened.current === recording) return;
      opened.current = recording;
      wasShown.current = false;
      const { settings, saved } = readMatchFile(game, recording.file);
      connection.watch(settings, saved);
      return;
    }
    if (opened.current && connection.getState().match?.replay) connection.leave();
    opened.current = null;
  }, [connection, recording, game, played]);
  useEffect(() => {
    if (!recording || opened.current !== recording) return;
    if (isReplay) wasShown.current = true;
    else if (wasShown.current && !isReopening) {
      wasShown.current = false;
      recording.onEnd(settings !== null);
    }
  }, [recording, isReplay, isReopening, settings]);
}
