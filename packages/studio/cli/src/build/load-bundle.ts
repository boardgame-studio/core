import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  PlatformError,
  randomAgent,
  type AnyAgent,
  type PlayerAgent,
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
 * rules and the agents, and checks them with `checkGame`. Throws a `Problem`.
 */
export async function loadBundle(
  folder: string,
): Promise<LoadedGame & { readonly bundle: Bundle }> {
  const bundle = readBundle(folder);
  const { rules, agents } = bundle.manifest;
  const loaded = await toProblem(async () =>
    checkGame({
      manifest: toGameManifest(bundle),
      rules: await importModule(path.join(bundle.folder, rules)),
      agents: agents === null ? null : await importModule(path.join(bundle.folder, agents)),
    }),
  );
  return { ...loaded, bundle };
}

/** The seed of the match that checks a bundle, so that a build plays the same match each time. */
const SEED = 'bgs build';
const MAX_COMMANDS = 5000;

/**
 * Plays one match with a game, to show that its rules and agents run where they are. Each agent
 * makes one of the first moves, and random moves play the rest, so that the match is quick. A game
 * that does not list its moves is played by its first agent.
 */
export async function playBundle(
  game: AnyGame,
  agents: ReadonlyMap<string, AnyAgent>,
): Promise<string> {
  const list = [...agents.values()];
  const fallback = game.getAvailableActions ? (randomAgent as AnyAgent) : list[0];
  if (!fallback) {
    return 'The game has no agents and does not list its moves, so no match was played.';
  }
  let moves = 0;
  const agent: PlayerAgent<unknown, never> = {
    chooseCommand: (choice) => {
      const chosen = list[moves] ?? fallback;
      moves += 1;
      return (chosen as PlayerAgent<unknown, never>).chooseCommand(choice);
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
      agents: () => agent,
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
