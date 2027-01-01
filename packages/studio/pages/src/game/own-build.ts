import type { BuildInfo } from '@boardgame-studio/studio-protocol';
import { createContext, use, useEffect, useMemo, useRef, useState } from 'react';
import type { AskedMatch } from '../host.js';
import type { GameConnection, Shelf } from './game-connection.js';

/** A build by its version, or `null` for the files of the game as they are now. */
type Played = string | null;

/**
 * A kept match that opens as a replay. The rules can have changed since then, so it is tried with
 * the build of its version and with what the Studio plays now, until one gives the same match.
 */
export interface FileReplay {
  /** What plays it now. */
  readonly version: Played;
  readonly file: unknown;
  readonly from: AskedMatch;
  /** It opened on the page Replays, and ends when the designer leaves that page. */
  readonly isFromReplays: boolean;
  /** What plays it when this one gives another match. */
  readonly rest: readonly Played[];
  /** With `isPlaying`, the designer plays on from one of its moves, with the same build. */
  readonly onEnd: (isPlaying: boolean) => void;
}

/** What plays a match of `version`, in order. The last one shows it also when it differs. */
export function orderBuilds(
  version: string,
  { builds, chosen, current }: { builds: readonly string[]; chosen: Played; current: string },
): readonly [Played, ...Played[]] {
  if (version === chosen || !builds.includes(version)) return [chosen];
  // The designer still works on this version, so its replay follows the files.
  if (chosen === null && version === current) return [null, version, null];
  return [version, chosen];
}

export interface OwnBuild {
  readonly replay: FileReplay | null;
  readonly open: (
    match: Pick<FileReplay, 'file' | 'from' | 'isFromReplays'>,
    order: readonly [Played, ...Played[]],
  ) => void;
  readonly tryNext: () => void;
}

export const OwnBuildContext = createContext<OwnBuild | null>(null);

export function useOwnBuild(): OwnBuild {
  const own = use(OwnBuildContext);
  if (!own) throw new Error('There is no place for a replay.');
  return own;
}

/** Keeps the replay above the page of the game, because each build has a page of its own. */
export function useOwnBuildState(
  shelf: Shelf,
  choose: (build: Played) => void,
): OwnBuild & { readonly close: () => void } {
  const [replay, setReplay] = useState<FileReplay | null>(null);
  return useMemo(() => {
    const show = (next: FileReplay | null) => {
      shelf.isHeld = next !== null;
      setReplay(next);
    };
    const withBuild = (
      match: Pick<FileReplay, 'file' | 'from' | 'isFromReplays'>,
      [version, ...rest]: readonly [Played, ...Played[]],
    ): FileReplay => ({
      ...match,
      version,
      rest,
      onEnd: (isPlaying) => {
        if (isPlaying) choose(version);
        show(null);
      },
    });
    return {
      replay,
      open: (match, order) => {
        show(withBuild(match, order));
      },
      tryNext: () => {
        const [next, ...more] = replay?.rest ?? [];
        if (replay && next !== undefined) show(withBuild(replay, [next, ...more]));
      },
      close: () => {
        show(null);
      },
    };
  }, [replay, shelf, choose]);
}

/** Goes to the next build when this one does not give the recorded match. */
export function useBestBuild(
  connection: GameConnection,
  { replay, tryNext }: OwnBuild,
  /** The build cannot be opened at all. */
  isBroken: boolean,
): void {
  /** The replay that stays with the files, also when they change later. */
  const settled = useRef<FileReplay | null>(null);
  const state = connection.getState();
  useEffect(() => {
    if (!replay || settled.current === replay) return;
    // Opening it has just changed the state.
    const { match, refusal, game, failure } = connection.getState();
    const shown = match?.replay;
    const isRefused = isBroken || refusal !== null || (!game && failure !== null);
    if (!shown && !isRefused) return;
    if ((isRefused || shown?.difference) && replay.rest.length > 0) {
      tryNext();
      return;
    }
    // A build only changes when its version is built again, and then it can be another one.
    if (replay.version === null || isRefused) settled.current = replay;
    if (isRefused) {
      replay.onEnd(false);
      connection.returnToPlaytest();
    }
  }, [connection, replay, tryNext, isBroken, state]);
}

/** What the replay says about the build that plays it. */
export interface PlayedBuild {
  readonly version: string;
  /** Whether it plays this build. Otherwise the build gave another match, as the files do now. */
  readonly isUsed: boolean;
}

export function describePlayed(
  replay: FileReplay | null,
  builds: readonly BuildInfo[],
): PlayedBuild | null {
  if (!replay) return null;
  const { version } = replay.from;
  if (replay.version === version) return { version, isUsed: true };
  const wasTried = replay.rest.length === 0 && builds.some((build) => build.version === version);
  return wasTried ? { version, isUsed: false } : null;
}
