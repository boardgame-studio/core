import {
  createRandom,
  teachGame,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
  type Tutorial,
} from '@boardgame-studio/sdk';
import { createSession, findDifference } from '@boardgame-studio/core-engine';
import { MatchAssertionError } from './assertion-error.js';
import { testPlayers } from './players.js';

export interface TutorialChecks {
  /** How many matches to play. The default is 10. */
  readonly matches?: number;
  readonly seed?: string;
}

/** One move of a tutorial, so that a test can compare what a text promises with what happens. */
export interface TutorialMove<View, Command> {
  /** The step of the learner when the move was made. The first one is 1. */
  readonly step: number;
  readonly playerId: PlayerId;
  readonly command: Command;
  /** What the learner saw before and after the move. */
  readonly before: View;
  readonly after: View;
}

/**
 * Checks the tutorial of a game. It plays the tutorial with several seeds, and checks that:
 *
 * - each `allow` leaves at least one legal move of the learner
 * - each move that `others` asks for is legal
 * - the learner gets to every step, and the match ends
 *
 * Returns the moves of each match, for a test that compares them with the texts.
 */
export function checkTutorial<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  tutorial: Tutorial<NoInfer<State>, NoInfer<Command>, NoInfer<View>, NoInfer<Options>>,
  { matches = 10, seed: baseSeed = 'tutorial' }: TutorialChecks = {},
): TutorialMove<View, Command>[][] {
  const taught = teachGame(game, tutorial);
  return Array.from({ length: matches }, (_item, match) => {
    const seed = `${baseSeed}-${match}`;
    const players = testPlayers(taught.players.min);
    const [learner = ''] = players;
    const random = createRandom(JSON.stringify(['check tutorial', seed]));
    const session = createSession(taught, { players, seed });
    const moves: TutorialMove<View, Command>[] = [];
    const getStep = () => taught.guide?.getStep(session.state) ?? 0;
    const fail = (problem: string) =>
      new MatchAssertionError(
        `${problem}\nStep: ${getStep()}, "${tutorial.steps[getStep() - 1]?.title ?? ''}"\nMoves so far: ${moves.length}\nSeed: ${seed}`,
      );

    while (session.status === 'active') {
      if (moves.length >= 10_000) throw fail('The tutorial did not end within 10000 moves.');
      const playerId = random.pick(session.activePlayers);
      const step = getStep();
      const view = session.getPlayerView(playerId);
      const listed = game.getAvailableActions?.(view, playerId) ?? [];
      if (playerId === learner) {
        const allow = tutorial.steps[step - 1]?.allow;
        if (allow && !listed.some((command) => allow(command, { playerId, view, step }))) {
          throw fail('No legal move of the learner fits the step.');
        }
      } else {
        const wish = tutorial.others?.({ playerId, view, step }) ?? null;
        if (wish && !listed.some((command) => findDifference(command, wish, 'command') === null)) {
          throw fail(
            `"others" asks ${playerId} for ${JSON.stringify(wish)}, but that is no legal move.`,
          );
        }
      }
      const actions = session.getAvailableActions(playerId);
      if (actions.length === 0) throw fail(`${playerId} must act, but the game lists no move.`);
      const command = random.pick(actions);
      const before = session.getPlayerView(learner);
      const outcome = session.submit(playerId, command);
      if (!outcome.ok) {
        const { code, message } = outcome.error;
        throw fail(`The game refused ${JSON.stringify(command)}. ${code}: ${message}`);
      }
      moves.push({ step, playerId, command, before, after: session.getPlayerView(learner) });
    }
    const reached = Math.max(0, ...moves.map(({ step }) => step));
    if (reached < tutorial.steps.length) {
      throw fail(`The match ended at step ${reached} of ${tutorial.steps.length}.`);
    }
    return moves;
  });
}
