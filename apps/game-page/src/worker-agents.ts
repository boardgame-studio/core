import {
  createRandom,
  type AnyAgent,
  type PlayerChoice,
  type Random,
  type RandomState,
  type SeededRandom,
} from '@boardgame-studio/sdk';
import type { CancellableAgent } from '@boardgame-studio/runtime-local';
import type { AgentRequest, AgentResponse } from './agent-messages.js';

/** The part of a `Worker` that the page uses. */
export interface AgentWorker {
  onmessage: ((event: { readonly data: AgentResponse }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
  postMessage(message: AgentRequest): void;
  terminate(): void;
}

type Choice = PlayerChoice<unknown, AgentRequest['actions'][number]>;

interface Pending {
  readonly worker: AgentWorker;
  readonly resolve: (response: AgentResponse) => void;
  readonly reject: (error: Error) => void;
}

/**
 * Lets the agents of a game think in workers, so that the page stays responsive, and so that an
 * agent over its time limit can be stopped. Each agent here stands for the one with the same name
 * in the workers; their `timeLimit` comes from the agents of the page.
 */
export function moveToWorkers(
  agents: ReadonlyMap<string, AnyAgent>,
  createWorker: () => AgentWorker,
): Map<string, CancellableAgent<unknown, Choice['actions'][number]>> {
  const idle: AgentWorker[] = [];
  const pending = new Map<number, Pending>();
  /** The request that each player waits for. */
  const thinking = new Map<string, number>();
  /** The loop keeps one `Random` for each player in a match; the workers continue its numbers. */
  const states = new WeakMap<Random, RandomState>();
  let nextId = 1;

  const take = (): AgentWorker => {
    const worker = idle.pop() ?? createWorker();
    worker.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      idle.push(worker);
      request.resolve(data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      for (const [id, request] of pending) {
        if (request.worker !== worker) continue;
        pending.delete(id);
        request.reject(new Error(event.message ?? 'The worker of the agents could not start.'));
      }
    };
    return worker;
  };

  const startOf = (random: Random): RandomState =>
    states.get(random) ??
    ('getState' in random
      ? (random as SeededRandom).getState()
      : createRandom(String(Math.random())).getState());

  const ask = (name: string, choice: Choice): Promise<Choice['actions'][number]> => {
    const id = nextId++;
    const worker = take();
    thinking.set(choice.playerId, id);
    const answer = new Promise<AgentResponse>((resolve, reject) => {
      pending.set(id, { worker, resolve, reject });
    });
    worker.postMessage({
      id,
      agent: name,
      playerId: choice.playerId,
      view: choice.view,
      actions: choice.actions,
      random: startOf(choice.random),
      timeLimit: choice.timeLimit ?? 0,
    });
    return answer.then((response) => {
      if (thinking.get(choice.playerId) === id) thinking.delete(choice.playerId);
      if ('error' in response) {
        const error = new Error(response.error.message);
        if (response.error.stack !== undefined) error.stack = response.error.stack;
        throw error;
      }
      states.set(choice.random, response.random);
      return response.command;
    });
  };

  /** Stops the worker of a player, so that a search over its time ends. */
  const cancel = (playerId: string): void => {
    const id = thinking.get(playerId);
    if (id === undefined) return;
    thinking.delete(playerId);
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    request.worker.terminate();
  };

  return new Map(
    [...agents].map(([name, agent]) => [
      name,
      {
        ...(agent.timeLimit !== undefined && { timeLimit: agent.timeLimit }),
        chooseCommand: (choice: Choice) => ask(name, choice),
        cancel,
      },
    ]),
  );
}

/** Starts a module worker in the browser, which runs the module at the address. */
export function startWorker(url: string): AgentWorker {
  const worker = new Worker(url, { type: 'module', name: 'agents' });
  const agentWorker: AgentWorker = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => {
      worker.postMessage(message);
    },
    terminate: () => {
      worker.terminate();
    },
  };
  worker.onmessage = (event: MessageEvent<AgentResponse>) => {
    agentWorker.onmessage?.(event);
  };
  worker.onerror = (event) => {
    agentWorker.onerror?.(event);
  };
  return agentWorker;
}
