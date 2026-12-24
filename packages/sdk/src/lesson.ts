import type { PlayerId } from './player.js';

/** What the learner reads now. It is plain data, so a host can send it to another page. */
export interface Lesson {
  /** The first one is 1. */
  readonly step: number;
  readonly steps: number;
  readonly title: string;
  readonly text: string;
  readonly hints?: Readonly<Record<string, string>>;
  /** Whether the match is over, and this is the text of its end. */
  readonly isOver: boolean;
}

/** What a tutorial adds to the rules of a game. Only `teachGame` makes it. */
export interface GameGuide<State, Command> {
  /** The step that the learner is at. The first one is 1. */
  getStep(state: State): number;
  /**
   * What a player reads now, or `null` for everybody who is not the learner. The text of a step
   * comes when it is their turn, so it can say what the others have just done.
   */
  getLesson(state: State, playerId: PlayerId): Lesson | null;
  /** Leaves only the commands that fit the step. */
  chooseActions(state: State, actions: readonly Command[], playerId: PlayerId): readonly Command[];
}
