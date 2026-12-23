import type { GameSession } from '@boardgame-studio/runtime-headless';
import {
  measureMetric,
  type GameCommand,
  type GameEvent,
  type GameMetric,
  type PlayerId,
} from '@boardgame-studio/sdk';

/** A match has another length each time, so its course is cut into this many equal parts. */
export const PARTS = 10;
/** The points of a timeline: the start, the end, and every 5% between them. */
export const POINTS = 21;

export interface SeatData {
  readonly commands: number;
  /** The decisions for which the game listed the legal actions, and how many it listed. */
  readonly decisions: number;
  readonly choices: number;
  /** The decisions with a single legal action. */
  readonly forced: number;
}

/** How often one seat used one type of command, in each part of the match. */
export interface ActionData {
  readonly type: string;
  readonly seat: number;
  readonly parts: readonly number[];
}

export interface MetricData {
  /** One number, or one for each seat. */
  readonly values: readonly (number | null)[];
  /** The same numbers at each point of the match, for a metric with a timeline. */
  readonly timeline?: readonly (readonly (number | null)[])[];
}

/** The numbers of one match, as plain data. */
export interface MatchData {
  /** A turn is a row of commands of one player. */
  readonly turns: number;
  readonly seats: readonly SeatData[];
  readonly actions: readonly ActionData[];
  /** For each part of the match, the decisions with listed actions and how many were listed. */
  readonly choices: readonly { readonly decisions: number; readonly choices: number }[];
  readonly events: Readonly<Record<string, number>>;
  /** By the ID of the metric in the game. */
  readonly metrics: Readonly<Record<string, MetricData>>;
}

type Session<State, Event extends GameEvent> = Pick<
  GameSession<State, GameCommand, Event, unknown, unknown, GameEvent>,
  'state' | 'history' | 'players'
>;

/** Collects the numbers of one match while it runs. */
export class Collector<State, Event extends GameEvent> {
  readonly #metrics: readonly GameMetric<State, Event>[];
  readonly #decisions: { readonly playerId: PlayerId; readonly choices: number }[] = [];
  readonly #events: Event[] = [];
  /** How much of the history is in `#events`. */
  #read = 0;
  /** For each metric with a timeline, its numbers after each command so far. */
  readonly #samples = new Map<string, (number | null)[][]>();

  constructor(metrics: readonly GameMetric<State, Event>[] = []) {
    this.#metrics = metrics;
  }

  /** Called before each choice. `choices` is the number of legal actions, or 0 without a list. */
  turn(session: Session<State, Event>, playerId: PlayerId, choices: number): void {
    this.#decisions.push({ playerId, choices });
    for (const metric of this.#metrics) if (metric.timeline) this.#sample(session, metric);
  }

  finish(session: Session<State, Event>): MatchData {
    const { players, history } = session;
    const metrics = this.#metrics.map((metric): [string, MetricData] => {
      const values = this.#sample(session, metric);
      if (!metric.timeline) return [metric.id, { values }];
      const samples = this.#samples.get(metric.id) ?? [];
      const timeline = Array.from({ length: POINTS }, (_item, point) => {
        const at = Math.round((point / (POINTS - 1)) * (samples.length - 1));
        return samples[at] ?? values;
      });
      return [metric.id, { values, timeline }];
    });

    const commands = history.flatMap((entry) => (entry.kind === 'command' ? [entry] : []));
    const partOf = (index: number) => Math.floor((index * PARTS) / commands.length);
    const actions = new Map<string, { type: string; seat: number; parts: number[] }>();
    let turns = 0;
    commands.forEach(({ playerId, command: { type } }, index) => {
      if (playerId !== commands[index - 1]?.playerId) turns += 1;
      const seat = players.indexOf(playerId);
      const key = JSON.stringify([type, seat]);
      const action = actions.get(key) ?? { type, seat, parts: Array<number>(PARTS).fill(0) };
      action.parts[partOf(index)] = (action.parts[partOf(index)] ?? 0) + 1;
      actions.set(key, action);
    });

    const listed = this.#decisions.map((decision, index) => ({ ...decision, part: partOf(index) }));
    const countOf = (chosen: typeof listed) => ({
      decisions: chosen.filter(({ choices }) => choices > 0).length,
      choices: chosen.reduce((sum, { choices }) => sum + choices, 0),
    });
    const events: Record<string, number> = {};
    for (const { type } of this.#events) events[type] = (events[type] ?? 0) + 1;
    return {
      turns,
      seats: players.map((playerId) => {
        const own = listed.filter((decision) => decision.playerId === playerId);
        return {
          commands: commands.filter((command) => command.playerId === playerId).length,
          ...countOf(own),
          forced: own.filter(({ choices }) => choices === 1).length,
        };
      }),
      actions: [...actions.values()],
      choices: Array.from({ length: PARTS }, (_item, part) =>
        countOf(listed.filter((decision) => decision.part === part)),
      ),
      events,
      metrics: Object.fromEntries(metrics),
    };
  }

  #sample(session: Session<State, Event>, metric: GameMetric<State, Event>): (number | null)[] {
    const { state, players, history } = session;
    for (; this.#read < history.length; this.#read += 1) {
      const entry = history[this.#read];
      if (entry && entry.kind !== 'undo') this.#events.push(...entry.events);
    }
    const values = measureMetric(metric, { state, players, events: this.#events });
    if (metric.timeline) {
      const samples = this.#samples.get(metric.id) ?? [];
      samples.push(values);
      this.#samples.set(metric.id, samples);
    }
    return values;
  }
}
