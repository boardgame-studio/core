import {
  describeBots,
  describeOptions,
  findMetrics,
  PlatformError,
  type BotInfo,
  type GameMetric,
} from '@boardgame-studio/sdk';
import {
  checkGame,
  type GameInfo,
  type LoadedGame,
  type ToGame,
} from '@boardgame-studio/studio-protocol';
import { createSoundControl, NO_SOUND } from '@boardgame-studio/renderer-protocol';
import { getBots } from './bots.js';
import { startWorker } from './worker-bots.js';
import { loadRenderer, type GameModules } from './game-modules.js';
import {
  openMatchTable,
  prepareMatch,
  type MatchTable,
  type MatchTableOptions,
  type StartMessage,
} from './match-table.js';
import {
  openReplayTable,
  prepareReplay,
  type ReplayMessage,
  type ReplayTable,
} from './replay-table.js';
import { StudioLink } from './studio-link.js';

export interface GamePageOptions {
  /** Where the game appears. */
  readonly stage: HTMLElement;
  readonly studioOrigin: string;
  /** The git commit of the code on this page, or `null` when it is not known exactly. */
  readonly commit: string | null;
  /** Loads the code of the game. It can have mistakes. */
  readonly load: () => Promise<GameModules>;
  /** Reports mistakes in the code that the local server finds. They say more than `load` does. */
  readonly onBuildError: (listener: (message: string) => void) => void;
}

/** Loads the game, and then does what the Studio says. */
export async function openGamePage(options: GamePageOptions): Promise<void> {
  const { stage, studioOrigin, commit, load, onBuildError } = options;
  const link = new StudioLink(studioOrigin);
  const fail = (error: unknown) => {
    console.error(error);
    const isError = error instanceof Error;
    link.send({
      type: 'failed',
      message: isError ? error.message : String(error),
      stack: isError ? (error.stack ?? null) : null,
    });
  };

  const buildErrors: string[] = [];
  onBuildError((message) => {
    buildErrors.push(message);
    link.send({ type: 'failed', message, stack: null });
  });
  let start: (message: StartMessage | ReplayMessage) => Promise<void> = () => Promise.resolve();
  let loadMetrics: () => Promise<readonly GameMetric[]> = () => Promise.resolve([]);
  let table: MatchTable | null = null;
  let replay: ReplayTable | null = null;
  const leave = async () => {
    const old = table ?? replay;
    table = null;
    replay = null;
    await old?.close();
  };

  const soundControl = createSoundControl();
  /** Opening and closing take time, so each message waits for the one before. */
  let work = Promise.resolve();
  link.onMessage((message) => {
    if (message.type === 'ping') {
      link.send({ type: 'pong' });
      return;
    }
    work = work.then(() => handle(message)).catch(fail);
  });
  const analyze = async (measured: ReplayTable) => {
    const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
    let metrics: readonly GameMetric[] = [];
    let problem: string | null = null;
    try {
      metrics = await loadMetrics();
    } catch (error) {
      problem = messageOf(error);
    }
    try {
      const analysis = await measured.analyze(metrics);
      if (analysis === null) return;
      link.send({ type: 'analysis', analysis: { ...analysis, problem }, problem: null });
    } catch (error) {
      if (replay === measured) {
        link.send({ type: 'analysis', analysis: null, problem: messageOf(error) });
      }
    }
  };
  const handle = async (message: Exclude<ToGame, { type: 'ping' }>) => {
    switch (message.type) {
      case 'start':
      case 'replay':
        await start(message);
        return;
      case 'leave':
        await leave();
        link.send({ type: 'match', match: null });
        return;
      case 'view':
        (table ?? replay)?.setViewer(message.viewer);
        return;
      case 'show': {
        const { revision, speed } = message;
        // A newer message can end the animation, so nothing waits for it here.
        void replay?.show(revision, speed).then(() => {
          link.send({ type: 'shown', revision });
        });
        return;
      }
      case 'analyze':
        // It takes a while, and the replay goes on meanwhile.
        if (replay) void analyze(replay);
        return;
      case 'sound':
        soundControl.set(message.sound);
        return;
      case 'undo':
        table?.undo();
        return;
      case 'pause':
        table?.setPaused(message.isPaused);
        return;
      case 'command': {
        const { id, player, command } = message;
        const problem = table
          ? table.submit(player, command)
          : { code: 'NO_MATCH', message: 'There is no match.' };
        link.send({ type: 'answer', id, problem });
      }
    }
  };

  try {
    const modules = await load();
    const loaded = checkGame(modules);
    const { game, describeEvent, tutorial } = loaded;
    const { botWorker, metrics } = modules;
    if (metrics) loadMetrics = async () => findMetrics(await metrics());
    const bots = getBots(loaded, botWorker ? () => startWorker(botWorker) : null);
    const baseOptions: Omit<MatchTableOptions, 'renderer'> = {
      stage,
      label: modules.manifest.name,
      commit,
      game,
      colors: modules.manifest.colors ?? [],
      describeEvent,
      bots,
      assets: modules.assets,
      soundControl,
      onChange: (match) => {
        link.send({ type: 'match', match });
      },
      onNotice: (message) => {
        link.send({ type: 'notice', message });
      },
      onError: fail,
    };
    start = async (message) => {
      let open: () => Promise<void>;
      try {
        // Each match can use another renderer of the game.
        const renderer = await loadRenderer(modules, message.renderer);
        if (message.settings.tutorial && !tutorial) {
          throw new PlatformError('NO_TUTORIAL', 'This game has no tutorial any more.');
        }
        const played = message.settings.tutorial && tutorial ? tutorial.game : game;
        open = prepare({ ...baseOptions, game: played, renderer }, message);
      } catch (error) {
        // Wrong settings are not a bug of the game, and the match before can continue.
        if (error instanceof PlatformError && error.code !== 'GAME_CODE_FAILED') {
          const hasMatch = table !== null || replay !== null;
          link.send({ type: 'refused', message: error.message, hasMatch });
          return;
        }
        await leave();
        link.send({ type: 'started' });
        throw error;
      }
      await leave();
      soundControl.set(message.sound ?? NO_SOUND);
      link.send({ type: 'started' });
      // The Studio forgets the notices of the match before, but these are about the game.
      for (const notice of loaded.notices) link.send({ type: 'notice', message: notice });
      await open();
    };
    /** Checks everything, and returns a function that shows the match. */
    const prepare = (
      tableOptions: MatchTableOptions,
      message: StartMessage | ReplayMessage,
    ): (() => Promise<void>) => {
      if (message.type === 'replay') {
        const prepared = prepareReplay(tableOptions, message);
        return async () => {
          replay = await openReplayTable(tableOptions, prepared);
        };
      }
      const prepared = prepareMatch(tableOptions, message);
      return async () => {
        if (prepared.notice !== null) link.send({ type: 'notice', message: prepared.notice });
        table = await openMatchTable(tableOptions, prepared, message);
      };
    };
    link.send({ type: 'ready', game: describeGame(loaded, describeBots(bots), modules) });
    for (const notice of loaded.notices) link.send({ type: 'notice', message: notice });
    // A large renderer takes a while to load, and the first match would wait for it. A problem shows
    // when a match starts.
    void loadRenderer(modules).catch(() => undefined);
  } catch (error) {
    // The browser says only that a module is missing. The message of the server can come later.
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (buildErrors.length === 0) fail(error);
  }
}

function describeGame(
  { game, tutorial }: LoadedGame,
  bots: BotInfo[],
  { manifest, renderers }: GameModules,
): GameInfo {
  const { id, version, players, optionsSchema } = game;
  return {
    id,
    version,
    players,
    optionsSchema: describeOptions(optionsSchema),
    colors: manifest.colors ?? [],
    bots,
    renderers: renderers.map(({ name, kind }) => ({ name, kind })),
    tutorial: tutorial && {
      players: tutorial.game.players.min,
      bot: tutorial.plan.bot ?? bots[0]?.id ?? null,
    },
  };
}
