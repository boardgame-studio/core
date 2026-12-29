import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SavedMatch } from '@boardgame-studio/core-engine';
import { nameOfTime, NO_VERSION, type MatchSettings } from '@boardgame-studio/studio-protocol';
import type { SaveKey } from './api/client.js';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { useRecording } from './game/use-recording.js';
import { DEFAULT_SCREEN, SCREENS } from './game/screens.js';
import { GuideButtons, GuideDrawer } from './guides/guide-drawer.js';
import { BuildSelect, useBuildChoice } from './builds.js';
import { BackLink, Header } from './header.js';
import { GameInfoContext, useHost, type AskedMatch } from './host.js';
import { MatchTools } from './match-tools.js';
import { Messages } from './messages.js';
import { EndScreen } from './panels/end-screen.js';
import { readColors, Seats } from './panels/seats.js';
import { LessonCard } from './panels/lesson-card.js';
import { useAnalytics } from './api/use-analytics.js';
import { useKeptPlaytest } from './saves/keep-playtest.js';
import { readMatchFile } from './saves/match-file.js';
import { Replays } from './saves/replays.js';
import { SavePanel } from './saves/save-panel.js';
import { Playtest } from './setup/playtest.js';
import { ShownMatchContext } from './side-panel.js';
import { SoundButton } from './sound/sound-button.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { bar, menu, page, gamesLink, section, recording, askAgent } = useHost();
  const { chosen } = useBuildChoice();
  const { project, error } = useProject();
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { url, game, settings, match, refusal, failure, viewer, playback, renderer, isReturning } =
    state;
  const { written, problem: keepProblem } = useKeptPlaytest(state);
  const replay = match?.replay ?? null;
  const isCovered = page !== undefined;
  /** A replay from the page Replays is a part of that page, and ends when the designer leaves it. */
  const isFromReplays = useRef(false);
  useEffect(() => {
    if (section !== 'playtest' || isCovered || !isFromReplays.current) return;
    isFromReplays.current = false;
    if (connection.getState().match?.replay) connection.leave();
  }, [section, isCovered, connection]);
  /** The file of the match that is open as a replay. Without one, it came from elsewhere. */
  const [watched, setWatched] = useState<AskedMatch | null>(null);
  useRecording(connection, recording);
  const analytics = useAnalytics(state.analysis !== null);
  const [screen, setScreen] = useState(DEFAULT_SCREEN);
  /** The match whose end screen the developer has closed. */
  const [closedEnd, setClosedEnd] = useState<object | null>(null);
  /** The guide of the game that is open, by its place in `game.json`. */
  const [guide, setGuide] = useState<number | null>(null);
  const name = project?.manifest.name;
  useEffect(() => {
    if (name !== undefined) document.title = `${name} - Boardgame Studio`;
  }, [name]);

  if (!project) {
    return (
      <div className="studio">
        {bar ?? (
          <header className="header">
            <BackLink>{gamesLink}</BackLink>
          </header>
        )}
        {menu}
        {isCovered && <main className="page">{page}</main>}
        <main className="stage" inert={isCovered}>
          <div className="notice">
            <p role={error === null ? 'status' : 'alert'}>{error ?? 'Opening the game…'}</p>
            {error !== null && chosen !== null && <BuildSelect />}
          </div>
        </main>
      </div>
    );
  }

  const gameVersion = project.manifest.version ?? NO_VERSION;
  /** Starts a match that the Studio keeps, in a new file unless it continues one. */
  const play = (
    next: MatchSettings,
    saved: SavedMatch | null = null,
    playtest: SaveKey = { version: gameVersion, name: nameOfTime(new Date()) },
  ) => {
    connection.start(next, saved, playtest);
  };
  const load = (file: unknown, playtest?: SaveKey) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    play(next, saved, playtest);
  };
  const watch = (file: unknown, from: AskedMatch | null = null) => {
    if (!game) return;
    setWatched(from);
    const { settings: next, saved } = readMatchFile(game, file);
    connection.watch(next, saved);
  };
  const replays = game && (
    <Replays
      bots={game.bots}
      version={written}
      refusal={section === 'replays' ? refusal : null}
      onWatch={(file, from) => {
        isFromReplays.current = section === 'replays';
        watch(file, from);
      }}
    />
  );
  // A match that runs goes on behind the replays, until one of them opens.
  const isOpening = recording !== undefined && refusal === null && failure === null;
  const listsReplays = section === 'replays' && !replay && !isOpening;
  const covering = page ?? (listsReplays ? replays : undefined);
  const hasCover = isCovered || listsReplays;
  // The first move makes the file of a playtest.
  const playing: AskedMatch | null =
    state.playtest && match && match.revision > 0
      ? { kind: 'playtest', version: state.playtest.version, name: state.playtest.name }
      : null;
  const asked = replay ? watched : playing;
  const askAboutMatch = () => {
    if (!match) return undefined;
    const move = match.revision;
    const { onAsk } = recording ?? {};
    if (onAsk)
      return () => {
        onAsk(move);
      };
    if (!askAgent || !asked || recording) return undefined;
    const { kind, version, name } = asked;
    return () => {
      askAgent({ kind, version, name, move });
    };
  };
  const ask = askAboutMatch();
  /** Shows a move in a replay. A running match first becomes a replay. */
  const openMove = (revision: number) => {
    if (replay || !settings || !match) {
      connection.showRevision(revision);
      return;
    }
    setWatched(playing);
    connection.watch(settings, match.saved, revision);
  };

  const header = (
    <Header
      project={project}
      game={game}
      isReplay={replay !== null}
      seats={
        settings && match && !hasCover ? (
          <Seats
            game={game}
            settings={settings}
            match={match}
            {...(!settings.tutorial && {
              onShow: (player) => {
                // A second click lets the picture follow the turns again.
                connection.setViewer(!replay && viewer === player ? null : player);
              },
            })}
          />
        ) : undefined
      }
    >
      {!hasCover && (
        <GuideButtons guides={project.manifest.guides} open={guide} onOpen={setGuide} />
      )}
      {!hasCover && settings && match?.usesSound && <SoundButton />}
    </Header>
  );
  const isMatchShown = settings !== null && !hasCover;

  return (
    <div className="studio">
      {isMatchShown ? header : (bar ?? header)}
      <ShownMatchContext value={isMatchShown ? settings : null}>{menu}</ShownMatchContext>
      <Messages
        state={state}
        projectProblem={project.problem ?? error ?? keepProblem}
        connection={connection}
      />
      {hasCover && (
        <GameInfoContext value={game}>
          <main className="page">{covering}</main>
        </GameInfoContext>
      )}
      <main className="stage" inert={hasCover}>
        {guide !== null && guide < project.manifest.guides.length && (
          <GuideDrawer
            index={guide}
            onClose={() => {
              setGuide(null);
            }}
          />
        )}
        {settings && match?.lesson && !match.lesson.isShown && <LessonCard lesson={match.lesson} />}
        <GameFrame
          url={url}
          name={project.manifest.name}
          screen={SCREENS[screen] ?? null}
          attach={connection.attach}
        />
        {settings && match?.result && !replay && closedEnd !== settings && (
          <EndScreen
            settings={settings}
            match={match}
            onNewMatch={() => {
              connection.leave();
            }}
            onReplay={() => {
              setWatched(playing);
              connection.watch(settings, match.saved);
            }}
            onClose={() => {
              setClosedEnd(settings);
            }}
          />
        )}
        {!settings && (
          <div className="cover">
            {isReturning && (
              <div className="notice">
                <p role="status">Back to the playtest…</p>
              </div>
            )}
            {isOpening && (
              <div className="notice">
                <p role="status">Opening the match…</p>
              </div>
            )}
            {!isReturning && (!recording || refusal !== null) && (game ?? !failure) && (
              <Playtest
                name={project.manifest.name}
                game={game}
                gameKey={connection.id}
                isBundle={project.bundle !== null && chosen === null}
                refusal={refusal}
                renderer={renderer}
                onRenderer={(next) => {
                  connection.setRenderer(next);
                }}
                onStart={(next) => {
                  play(next);
                }}
                onLearn={(next) => {
                  connection.start(next);
                }}
                onContinue={load}
                written={written}
              />
            )}
            {section === undefined && replays}
            {!game && failure && chosen !== null && <BuildSelect />}
          </div>
        )}
      </main>
      {settings && (
        <MatchTools
          {...{ settings, match, game, renderer, viewer, screen, playback, analytics }}
          colors={match ? readColors(game, settings, match) : undefined}
          shown={settings}
          analysis={state.analysis}
          isInert={hasCover}
          onScreen={setScreen}
          controls={{
            undo: () => {
              connection.undo();
            },
            setPaused: (isPaused) => {
              connection.setPaused(isPaused);
            },
            restart: () => {
              if (settings.tutorial) connection.start(settings);
              else play(settings);
            },
            ...(ask && { askAgent: ask }),
            leave: () => {
              connection.leave();
            },
            setViewer: (next) => {
              connection.setViewer(next);
            },
            setRenderer: (next) => {
              connection.setRenderer(next);
            },
            openMove,
            setPlaying: (isPlaying) => {
              connection.setPlaying(isPlaying);
            },
            setSpeed: (speed) => {
              connection.setSpeed(speed);
            },
            ...(replay?.canAnalyze && { analyze: connection.analyze }),
            submit: (player, command) => connection.submit(player, command),
          }}
          saves={
            match && (
              <SavePanel
                gameVersion={gameVersion}
                settings={settings}
                match={match}
                onLoad={load}
                onWatch={(file) => {
                  watch(file);
                }}
              />
            )
          }
        />
      )}
    </div>
  );
}
