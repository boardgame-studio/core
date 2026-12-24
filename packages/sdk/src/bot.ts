import { PlatformError } from './errors.js';
import type { GameCommand } from './game-definition.js';
import type { PlayerId } from './player.js';
import type { Random } from './random.js';

/** What a player knows when they choose a command. It contains no secrets of other players. */
export interface PlayerChoice<View, Command> {
  readonly playerId: PlayerId;
  readonly view: View;
  /** The legal commands, or an empty list when the game does not list them. */
  readonly actions: readonly Command[];
  /** Random numbers for this player. They have no effect on the randomness of the game. */
  readonly random: Random;
  /**
   * How long the bot may think about this move, in milliseconds, when the host gives it a budget.
   * After that the host plays a random legal move instead, so a bot that searches should stop in
   * time.
   */
  readonly timeLimit?: number;
}

/**
 * A computer player.
 *
 * To keep matches reproducible, a bot uses only the data that it receives.
 */
export interface Bot<View, Command> {
  /** Chooses a legal command. It can take its time, for example to ask a language model. */
  chooseCommand(choice: PlayerChoice<View, Command>): Command | Promise<Command>;
  /**
   * The time this bot needs for one move, in milliseconds, when it needs another budget than the
   * host's default of 5 seconds.
   */
  readonly timeLimit?: number;
}

/** A computer player that picks any legal command. It works for every game that lists its actions. */
export const randomBot = {
  chooseCommand<Command>({ playerId, actions, random }: PlayerChoice<unknown, Command>): Command {
    if (actions.length === 0) {
      throw new PlatformError(
        'NO_AVAILABLE_ACTIONS',
        `"${playerId}" must act, but the game lists no commands. A random player needs a game with "getAvailableActions".`,
      );
    }
    return random.pick(actions);
  },
};

/** A bot of any game. */
export type AnyBot = Bot<unknown, GameCommand>;

/** One bot that a game offers, with what a person reads when they choose it. */
export interface BotEntry<View = unknown, Command = GameCommand> {
  /** Names the bot in settings and saved matches, so it stays the same when the name changes. */
  readonly id: string;
  /** What a person reads in the list of bots, such as `Hard`. */
  readonly name: string;
  /** How the bot plays, in a sentence. */
  readonly description?: string;
  readonly bot: Bot<View, Command>;
}

/** The random player as every host offers it. Its ID works in a match even when a list hides it. */
export const RANDOM_BOT: BotEntry = {
  id: 'Random',
  name: 'Random',
  description: 'Plays any legal move.',
  bot: randomBot,
};

/** What a host shows about a bot. It holds no code, so it can go to another page or computer. */
export interface BotInfo {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
}

/** The limits of a list of bots, for every host that shows it. */
export const BOT_LIMITS = { count: 50, id: 100, name: 60, description: 300 } as const;

/**
 * Lists the bots of a game. The module under `bots` in `game.json` has this list as its default
 * export, and every host offers the bots in this order. Throws a `PlatformError` with the code
 * `INVALID_BOTS` when the list has a mistake.
 */
export function defineBots<View, Command>(
  bots: readonly BotEntry<View, Command>[],
): readonly BotEntry<View, Command>[] {
  checkBots(bots);
  return bots;
}

/** Says whether a value is a bot: an object with a `chooseCommand` method. */
export function isBot(value: unknown): value is AnyBot {
  return isObject(value) && typeof value.chooseCommand === 'function';
}

/**
 * The bots of a game by their IDs, in the order of the game, from its bots module.
 *
 * A module without the list of `defineBots`, as games had before it, offers each export that is a
 * bot, under the name of the export.
 */
export function findBots(module: Readonly<Record<string, unknown>>): Map<string, BotEntry> {
  const list = module.default;
  if (list === undefined || isBot(list)) {
    return new Map(
      Object.entries(module)
        .filter((entry): entry is [string, AnyBot] => isBot(entry[1]))
        .map(([id, bot]) => [id, { id, name: id, bot }]),
    );
  }
  checkBots(list);
  return new Map(list.map((entry) => [entry.id, entry]));
}

/**
 * The bots that a person can choose in a game: its own, and then the random player when the game
 * lists its actions and has no random bot itself.
 */
export function offerBots(
  { getAvailableActions }: { readonly getAvailableActions?: unknown },
  bots: ReadonlyMap<string, BotEntry>,
): Map<string, BotEntry> {
  const isRandom = (text: string) => text.toLowerCase() === 'random';
  const hasOwn = [...bots.values()].some(({ id, name }) => isRandom(id) || isRandom(name));
  return hasOwn || getAvailableActions === undefined
    ? new Map(bots)
    : new Map([...bots, [RANDOM_BOT.id, RANDOM_BOT]]);
}

/** What a host shows about the bots of a game. */
export function describeBots(bots: ReadonlyMap<string, BotEntry>): BotInfo[] {
  return [...bots.values()].map(({ id, name, description }) => ({
    id,
    name,
    description: description ?? null,
  }));
}

function checkBots(list: unknown): asserts list is readonly BotEntry[] {
  if (!Array.isArray(list)) throw invalid('The bots of a game must be a list from "defineBots".');
  if (list.length > BOT_LIMITS.count) {
    throw invalid(`A game can have at most ${String(BOT_LIMITS.count)} bots.`);
  }
  const ids = new Set<string>();
  for (const [index, entry] of (list as readonly unknown[]).entries()) {
    const place = `Bot ${String(index + 1)}`;
    if (!isObject(entry)) throw invalid(`${place} must be an object with "id", "name" and "bot".`);
    const { id, name, description, bot } = entry;
    checkText(place, 'id', id);
    checkText(place, 'name', name);
    if (description !== undefined) checkText(place, 'description', description);
    if (!isBot(bot)) throw invalid(`${place} needs a "bot" with a "chooseCommand" method.`);
    if (ids.has(id)) throw invalid(`Two bots have the ID "${id}". Each one needs its own.`);
    ids.add(id);
  }
}

function checkText(
  place: string,
  field: 'id' | 'name' | 'description',
  value: unknown,
): asserts value is string {
  const max = BOT_LIMITS[field];
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw invalid(`${place} needs "${field}" with 1 to ${String(max)} characters.`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function invalid(message: string): PlatformError {
  return new PlatformError('INVALID_BOTS', message);
}
