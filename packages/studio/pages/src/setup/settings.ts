import {
  matchSettingsSchema,
  type GameInfo,
  type MatchSettings,
  type Seat,
} from '@boardgame-studio/studio-protocol';

/** A short seed that a person can read and type. */
export function createSeed(): string {
  return crypto.randomUUID().slice(0, 8);
}

/** The first seat is for the designer, and the others are for bots, if possible. */
function createSeat({ bots }: GameInfo, index: number): Seat {
  return { name: `Player ${index + 1}`, bot: index === 0 ? null : (bots[0]?.id ?? null) };
}

/** How the tutorial of a game starts, or `null` when it has none. The developer is the learner. */
export function createTutorialSettings(game: GameInfo): MatchSettings | null {
  if (!game.tutorial) return null;
  const { players, bot } = game.tutorial;
  const seats = Array.from({ length: players }, (_item, index): Seat => ({
    name: `Player ${index + 1}`,
    bot: index === 0 ? null : bot,
  }));
  return { seats, options: {}, seed: createSeed(), tutorial: true };
}

/** Adds or removes seats at the end. */
export function resizeSeats(game: GameInfo, seats: readonly Seat[], count: number): Seat[] {
  return Array.from({ length: count }, (_item, index) => seats[index] ?? createSeat(game, index));
}

/** Who plays with the designer. */
export type Company = 'bots' | 'yourself';

/** Who the seats say plays with the designer, who has the first one. */
export function readCompany([, ...others]: readonly Seat[]): Company {
  return others.some(({ bot }) => bot === null) ? 'yourself' : 'bots';
}

/** Gives the other seats to bots or to the designer. */
export function chooseCompany(game: GameInfo, seats: readonly Seat[], company: Company): Seat[] {
  const [bot] = game.bots;
  // Alone, there is nobody to play against. Without bots, only one person can play alone.
  const count =
    company === 'yourself' ? Math.max(seats.length, 2) : bot ? seats.length : game.players.min;
  return resizeSeats(game, seats, count).map((seat, index) =>
    index === 0
      ? { ...seat, bot: null }
      : { ...seat, bot: company === 'bots' ? (bot?.id ?? null) : null },
  );
}

/** Gives a seat a color, or takes its choice back with `null`. */
export function chooseColor(seats: readonly Seat[], index: number, color: string | null): Seat[] {
  return seats.map(({ color: before, ...seat }, at) => {
    const next = at === index ? (color ?? undefined) : before;
    return next === undefined ? seat : { ...seat, color: next };
  });
}

/**
 * Returns the last settings of this game, as far as they still fit. The game can have changed since
 * then.
 */
export function restoreSettings(
  game: GameInfo,
  defaults: Readonly<Record<string, unknown>>,
  stored: string | null,
): MatchSettings {
  const { min, max } = game.players;
  const parsed = matchSettingsSchema.safeParse(parse(stored));
  const last = parsed.success ? parsed.data : null;
  const count = Math.min(Math.max(last?.seats.length ?? min, min), max);
  const seats = resizeSeats(game, last?.seats ?? [], count).map(({ color, ...seat }): Seat => ({
    ...seat,
    bot: game.bots.some(({ id }) => id === seat.bot) ? seat.bot : null,
    ...(color !== undefined && game.colors.some(({ id }) => id === color) ? { color } : {}),
  }));
  const options = last?.options;
  const known =
    typeof options === 'object' && options !== null
      ? Object.fromEntries(Object.entries(options).filter(([name]) => name in defaults))
      : {};
  return { seats, options: { ...defaults, ...known }, seed: createSeed() };
}

function parse(json: string | null): unknown {
  try {
    return json === null ? null : (JSON.parse(json) as unknown);
  } catch {
    return null;
  }
}
