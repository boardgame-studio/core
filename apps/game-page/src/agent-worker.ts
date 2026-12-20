import { findAgents, restoreRandom } from '@boardgame-studio/sdk';
import type { AgentRequest, AgentResponse } from './agent-messages.js';

/** The part of a worker's global scope that serves the agents. */
export interface WorkerScope {
  onmessage: ((event: { readonly data: AgentRequest }) => void) | null;
  postMessage(message: AgentResponse): void;
}

/**
 * Answers the requests of the page with the agents of the game. It runs in a worker, so the page
 * can stop an agent that thinks too long.
 */
export function serveAgents(module: Readonly<Record<string, unknown>>, scope: WorkerScope): void {
  const agents = findAgents(module);
  scope.onmessage = ({ data }) => {
    const { id, agent: name, playerId, view, actions, timeLimit } = data;
    const random = restoreRandom(data.random);
    void (async () => {
      const agent = agents.get(name);
      if (!agent) throw new Error(`The agents of this game have no export "${name}".`);
      return agent.chooseCommand({ playerId, view, actions, random, timeLimit });
    })().then(
      (command) => {
        scope.postMessage({ id, command, random: random.getState() });
      },
      (error: unknown) => {
        const { message, stack } =
          error instanceof Error ? error : { message: String(error), stack: undefined };
        scope.postMessage({ id, error: { message, ...(stack !== undefined && { stack }) } });
      },
    );
  };
}
