import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  PlatformError,
  randomBot,
  type AnyBot,
  type Bot,
  type BotEntry,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { playMatch } from '@boardgame-studio/runtime-headless';
import { checkGame, type AnyGame, type LoadedGame } from '@boardgame-studio/studio-protocol';
import { Problem, readBundle, toGameManifest, type Bundle } from '@boardgame-studio/studio-project';

/** Imports a module of a bundle in Node.js. */
export async function importModule(file: string): Promise<Readonly<Record<string, unknown>>> {
  return (await import(pathToFileURL(file).href)) as Readonly<Record<string, unknown>>;
}

/** Turns the errors of the platform into a `Problem`, which the command shows without a stack. */
export async function toProblem<Result>(load: () => Result | Promise<Result>): Promise<Result> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof PlatformError) throw new Problem(error.message);
    throw error;
  }
}

/**
 * Loads a game bundle in Node.js, as a host does: checks its manifest and its hashes, imports the
 * rules and the bots, and checks them with `checkGame`. Throws a `Problem`.
 */
export async function loadBundle(
  folder: string,
): Promise<LoadedGame & { readonly bundle: Bundle }> {
  const bundle = readBundle(folder);
  const { rules, bots } = bundle.manifest;
  const loaded = await toProblem(async () =>
    checkGame({
      manifest: toGameManifest(bundle),
      rules: await importModule(path.join(bundle.folder, rules)),
      bots: bots === null ? null : await importModule(path.join(bundle.folder, bots)),
    }),
  );
  return { ...loaded, bundle };
}

/** The seed of the match that checks a bundle, so that a build plays the same match each time. */
const SEED = 'bgs build';
const MAX_COMMANDS = 5000;

/**
 * Plays one match with a game, to show that its rules and bots run where they are. Each bot
 * makes one of the first moves, and random moves play the rest, so that the match is quick. A game
 * that does not list its moves is played by its first bot.
 */
export async function playBundle(
  game: AnyGame,
  bots: ReadonlyMap<string, BotEntry>,
): Promise<string> {
  const list = [...bots.values()].map(({ bot }) => bot);
  const fallback = game.getAvailableActions ? (randomBot as AnyBot) : list[0];
  if (!fallback) {
    return 'The game has no bots and does not list its moves, so no match was played.';
  }
  let moves = 0;
  const bot: Bot<unknown, never> = {
    chooseCommand: (choice) => {
      const chosen = list[moves] ?? fallback;
      moves += 1;
      return (chosen as Bot<unknown, never>).chooseCommand(choice);
    },
  };
  const players: PlayerId[] = Array.from(
    { length: game.players.min },
    (_, index) => `p${String(index + 1)}`,
  );
  try {
    const session = await playMatch(game, {
      players,
      seed: SEED,
      bots: () => bot,
      maxCommands: MAX_COMMANDS,
    });
    const count = session.revision;
    return session.result === null
      ? `Played ${String(count)} moves, and the match had not ended yet.`
      : `Played a match of ${String(count)} moves to its end.`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Problem(`The bundle could not play a match: ${message}`);
  }
}
