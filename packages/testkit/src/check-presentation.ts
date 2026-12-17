import {
  createRandom,
  findNonJson,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
} from '@boardgame-studio/game-sdk';
import {
  findEffectProblems,
  listOfferedIntents,
  type GamePresentationModel,
} from '@boardgame-studio/presentation-contract';
import {
  buildModel,
  type GamePresentationAdapter,
  type PresentationInput,
} from '@boardgame-studio/presentation-sdk';
import { createSession, findDifference } from '@boardgame-studio/state-engine';
import { MatchAssertionError } from './assertion-error.js';
import { findText, type PrivacyRules } from './check-privacy.js';
import { testPlayers } from './players.js';

export interface PresentationChecks<State> extends Pick<PrivacyRules<State>, 'secrets'> {
  /** The default is 5. */
  readonly matches?: number;
  readonly seed?: string;
  readonly options?: unknown;
  /** A match that needs more commands fails the check. The default is 10,000. */
  readonly maxCommands?: number;
}

const SCREENS = [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];
/** Enough for a choice with several steps, even when a player changes their mind often. */
const MAX_INTENTS = 2000;

/**
 * Plays complete matches through the presentation adapter, without a screen. Players choose any
 * action that the picture offers.
 *
 * It checks that:
 *
 * - the picture is valid for every player, on a large and on a small screen
 * - the offered actions lead to legal commands, and are enough to finish the match
 * - animations fit the pictures before and after them
 * - the pictures contain none of the given secrets, also not in an ID
 */
export function checkPresentation<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
  Interaction,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  adapter: GamePresentationAdapter<View, Command, PlayerEvent, Interaction>,
  {
    matches = 5,
    seed: baseSeed = 'check',
    options,
    maxCommands = 10_000,
    secrets = () => [],
  }: PresentationChecks<State> = {},
): void {
  const { min, max } = game.players;
  for (let match = 0; match < matches; match++) {
    const seed = `${baseSeed}-${match}`;
    const players = testPlayers(min + (match % (max - min + 1)));
    const random = createRandom(JSON.stringify(['intents', seed]));
    const session = createSession(game, { players, seed, options });
    const screen = SCREENS[match % SCREENS.length] ?? { width: 0, height: 0 };
    const fail = (playerId: PlayerId, problem: string) =>
      new MatchAssertionError(
        `${problem}\nPlayer: ${playerId}\nRevision: ${session.revision}\nSeed: ${seed}\nScreen: ${screen.width} x ${screen.height}`,
      );

    const interactions = new Map(players.map((id) => [id, adapter.initialInteraction]));
    const createInput = (playerId: PlayerId): PresentationInput<View, Command, Interaction> => ({
      playerId,
      view: session.getPlayerView(playerId),
      actions: session.getAvailableActions(playerId),
      interaction: interactions.get(playerId) as Interaction,
      pendingCommand: null,
      activePlayers: session.activePlayers,
      result: session.result,
      names: Object.fromEntries(players.map((id) => [id, id.toUpperCase()])),
      screen,
    });
    const build = (
      playerId: PlayerId,
      change: Partial<PresentationInput<View, Command, Interaction>> = {},
    ): GamePresentationModel => {
      const input = { ...createInput(playerId), ...change };
      const model = buildModel(adapter, input, session.revision);
      const problem = findNonJson({ model, interaction: input.interaction });
      if (problem !== null) throw fail(playerId, `"${problem}" is not plain JSON data.`);
      const leak = findText(model, secrets(session.state, playerId));
      if (leak)
        throw fail(playerId, `The picture shows the secret "${leak.secret}" in "${leak.path}".`);
      return model;
    };

    /** Clicks until the player has chosen a command. */
    const chooseCommand = (playerId: PlayerId): Command => {
      for (let step = 0; step < MAX_INTENTS; step++) {
        const offered = listOfferedIntents(build(playerId));
        if (offered.length === 0) break;
        const intent = random.pick(offered);
        const input = createInput(playerId);
        const outcome = adapter.mapIntent(intent, input);
        if (outcome && 'command' in outcome) {
          const { command } = outcome;
          if (!input.actions.some((action) => findDifference(action, command, '') === null)) {
            throw fail(
              playerId,
              `${JSON.stringify(intent)} leads to ${JSON.stringify(command)}, which is not legal now.`,
            );
          }
          return command;
        }
        if (outcome) interactions.set(playerId, outcome.interaction);
      }
      throw fail(playerId, 'The picture offers no way to choose a command.');
    };

    let models = new Map(players.map((id) => [id, build(id)]));
    while (session.status === 'active') {
      if (session.revision >= maxCommands) {
        throw fail(players[0] ?? '', `The match did not end within ${maxCommands} commands.`);
      }
      const acting = random.pick(session.activePlayers);
      const command = chooseCommand(acting);
      build(acting, { pendingCommand: command });
      const outcome = session.submit(acting, command);
      if (!outcome.ok) throw fail(acting, `The game refused a command: ${outcome.error.message}`);

      const nextModels = new Map<PlayerId, GamePresentationModel>();
      for (const playerId of players) {
        interactions.set(
          playerId,
          adapter.updateInteraction
            ? adapter.updateInteraction(createInput(playerId))
            : adapter.initialInteraction,
        );
        const next = build(playerId);
        nextModels.set(playerId, next);
        const previous = models.get(playerId) ?? next;
        const effect =
          adapter.mapEvents?.(session.getPlayerEvents(outcome.events, playerId), {
            previous,
            next,
            input: createInput(playerId),
          }) ?? null;
        const problems = effect ? findEffectProblems(effect, previous, next) : [];
        if (problems.length > 0) throw fail(playerId, problems.join('\n'));
      }
      models = nextModels;
    }
  }
}
