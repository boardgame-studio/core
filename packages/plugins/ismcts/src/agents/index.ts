import type {
  GameCommand,
  GameDefinition,
  GameEvent,
  PlayerAgent,
  PlayerChoice,
  PlayerId,
  Random,
} from '@boardgame-studio/game-sdk';

// Browsers and Node.js both have it, but the code of a game is compiled without their types.
declare function setTimeout(callback: () => void, delay: number): unknown;

/** What the search needs from a game, besides its rules. */
export interface SearchModel<State, Command extends GameCommand, View> {
  /** The rules. They must list their actions with `getAvailableActions`. */
  readonly game: Pick<
    GameDefinition<State, Command, GameEvent, View, unknown>,
    'getActivePlayers' | 'transition' | 'getPlayerView' | 'getAvailableActions' | 'getGameResult'
  >;
  /**
   * Returns a complete state that fits everything the player knows. It fills in the hidden parts,
   * such as the other hands, with a guess. A good guess uses what the view tells, such as cards
   * that a player has revealed.
   */
  determinize(view: View, playerId: PlayerId, random: Random): State;
  /**
   * Chooses a command for the quick matches that the search plays to the end. The default picks any
   * action. A better policy makes the search stronger with fewer simulations.
   */
  playout?(choice: {
    readonly state: State;
    readonly playerId: PlayerId;
    readonly actions: readonly Command[];
    readonly random: Random;
  }): Command;
  /**
   * Scores a match that is not over after `maxDepth` commands, from 0 (lost) to 1 (won), for each
   * player. Without it, an unfinished match counts as a draw for everybody.
   */
  evaluate?(state: State, players: readonly PlayerId[]): Readonly<Record<PlayerId, number>>;
}

export interface SearchSettings {
  /** The number of simulations for each move. More is stronger and slower. */
  readonly iterations: number;
  /** How much the search tries moves that look worse. The default is 0.7. */
  readonly exploration?: number;
  /** A quick match stops after this many commands, and `evaluate` scores it. The default is 200. */
  readonly maxDepth?: number;
  /**
   * The simulations between two pauses, in which the page can draw. The default is 50. It changes
   * when the search pauses, never what it chooses.
   */
  readonly pauseEvery?: number;
}

/** A node of the tree: the moves that were tried from here, with their results. */
interface SearchNode<Command> {
  readonly command: Command | null;
  readonly actor: PlayerId | null;
  readonly children: Map<string, SearchNode<Command>>;
  visits: number;
  /** How often the node could have been chosen. Hidden information makes moves come and go. */
  availability: number;
  /** The sum of the rewards of the actor who chose the move. */
  reward: number;
}

/**
 * Makes a computer player that searches with Information Set Monte Carlo Tree Search.
 *
 * For each simulation, it guesses the hidden parts of the state, plays the match to the end, and
 * learns which of its moves win most. It gives the same answer for the same choice, because it uses
 * only the random numbers of the player and a fixed number of simulations.
 */
export function createSearchAgent<State, Command extends GameCommand, View>(
  model: SearchModel<State, Command, View>,
  settings: SearchSettings,
): PlayerAgent<View, Command> {
  return {
    async chooseCommand(choice) {
      return searchCommand(model, settings, choice, () => pause());
    },
  };
}

/** Lets the page draw and react between simulations. */
function pause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Runs the search. `onPause` is called every `pauseEvery` simulations. */
export async function searchCommand<State, Command extends GameCommand, View>(
  model: SearchModel<State, Command, View>,
  settings: SearchSettings,
  { playerId, view, actions, random }: PlayerChoice<View, Command>,
  onPause: () => Promise<void> = () => Promise.resolve(),
): Promise<Command> {
  const first = actions[0];
  if (first === undefined) throw new Error(`"${playerId}" has no legal command to choose.`);
  if (actions.length === 1) return first;
  const { iterations, exploration = 0.7, maxDepth = 200, pauseEvery = 50 } = settings;
  const { game } = model;
  const root = createNode<Command>(null, null);
  const rootKeys = new Set(actions.map((action) => JSON.stringify(action)));

  for (let iteration = 0; iteration < iterations; iteration++) {
    if (iteration > 0 && iteration % pauseEvery === 0) await onPause();
    let state = model.determinize(view, playerId, random);
    let players: readonly PlayerId[] = getPlayers(game, state, playerId);
    const path: SearchNode<Command>[] = [root];
    let node = root;
    let depth = 0;

    // Selection and expansion: follow the tree while every legal move has been tried.
    for (;;) {
      const actor = game.getActivePlayers(state)[0];
      if (actor === undefined) break;
      const legal = listActions(game, state, actor, node === root ? rootKeys : null);
      if (legal.length === 0) break;
      const untried = legal.filter(({ key }) => !node.children.has(key));
      let next: SearchNode<Command>;
      if (untried.length > 0) {
        const { key, command } = random.pick(untried);
        next = createNode(command, actor);
        node.children.set(key, next);
      } else {
        next = pickChild(node, legal, exploration);
      }
      for (const { key } of legal) {
        const child = node.children.get(key);
        if (child) child.availability++;
      }
      if (next.command === null) break;
      const result = game.transition(state, next.command, { playerId: actor, random });
      if (!result.ok) break;
      state = result.state;
      players = mergePlayers(players, game.getActivePlayers(state));
      depth++;
      path.push(next);
      node = next;
      if (untried.length > 0) break;
    }

    // Playout: finish the match quickly.
    for (; depth < maxDepth; depth++) {
      const actor = game.getActivePlayers(state)[0];
      if (actor === undefined) break;
      const legal = game.getAvailableActions?.(game.getPlayerView(state, actor), actor) ?? [];
      if (legal.length === 0) break;
      const command = model.playout
        ? model.playout({ state, playerId: actor, actions: legal, random })
        : random.pick(legal);
      const result = game.transition(state, command, { playerId: actor, random });
      if (!result.ok) break;
      state = result.state;
    }

    // Backpropagation: each move learns how good the result was for the player who chose it.
    const rewards = getRewards(model, state, players);
    for (const step of path) {
      step.visits++;
      if (step.actor !== null) step.reward += rewards[step.actor] ?? 0.5;
    }
  }

  let best = first;
  let bestVisits = -1;
  for (const action of actions) {
    const visits = root.children.get(JSON.stringify(action))?.visits ?? 0;
    if (visits > bestVisits) {
      best = action;
      bestVisits = visits;
    }
  }
  return best;
}

function createNode<Command>(command: Command | null, actor: PlayerId | null): SearchNode<Command> {
  return { command, actor, children: new Map(), visits: 0, availability: 0, reward: 0 };
}

interface KeyedCommand<Command> {
  readonly key: string;
  readonly command: Command;
}

function listActions<State, Command extends GameCommand, View>(
  game: SearchModel<State, Command, View>['game'],
  state: State,
  actor: PlayerId,
  allowed: ReadonlySet<string> | null,
): KeyedCommand<Command>[] {
  const actions = game.getAvailableActions?.(game.getPlayerView(state, actor), actor) ?? [];
  return actions
    .map((command) => ({ key: JSON.stringify(command), command }))
    .filter(({ key }) => allowed === null || allowed.has(key));
}

/** The child with the best balance of a high reward and few visits. */
function pickChild<Command>(
  node: SearchNode<Command>,
  legal: readonly KeyedCommand<Command>[],
  exploration: number,
): SearchNode<Command> {
  let best: SearchNode<Command> | null = null;
  let bestScore = -Infinity;
  for (const { key } of legal) {
    const child = node.children.get(key);
    if (!child) continue;
    const score =
      child.reward / Math.max(child.visits, 1) +
      exploration *
        Math.sqrt(Math.log(Math.max(child.availability, 1)) / Math.max(child.visits, 1));
    if (score > bestScore) {
      best = child;
      bestScore = score;
    }
  }
  if (!best) throw new Error('The search found no move to choose.');
  return best;
}

function getPlayers<State, Command extends GameCommand, View>(
  game: SearchModel<State, Command, View>['game'],
  state: State,
  playerId: PlayerId,
): readonly PlayerId[] {
  return mergePlayers([playerId], game.getActivePlayers(state));
}

function mergePlayers(known: readonly PlayerId[], more: readonly PlayerId[]): readonly PlayerId[] {
  return more.every((id) => known.includes(id)) ? known : [...new Set([...known, ...more])];
}

/** 1 for a sole winner, a share for a shared win, 0 for a loss, 0.5 for everybody in a draw. */
function getRewards<State, Command extends GameCommand, View>(
  model: SearchModel<State, Command, View>,
  state: State,
  players: readonly PlayerId[],
): Readonly<Record<PlayerId, number>> {
  const result = model.game.getGameResult(state);
  if (result === null) {
    return model.evaluate?.(state, players) ?? Object.fromEntries(players.map((id) => [id, 0.5]));
  }
  if (result.winners.length === 0) return Object.fromEntries(players.map((id) => [id, 0.5]));
  const share = 1 / result.winners.length;
  return Object.fromEntries(players.map((id) => [id, result.winners.includes(id) ? share : 0]));
}
