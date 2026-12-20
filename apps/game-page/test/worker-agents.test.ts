import { createRandom, type GameCommand, type PlayerAgent } from '@boardgame-studio/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { AgentRequest } from '../src/agent-messages.js';
import { serveAgents, type WorkerScope } from '../src/agent-worker.js';
import { moveToWorkers, type AgentWorker } from '../src/worker-agents.js';

type Agent = PlayerAgent<unknown, GameCommand>;

/** Workers in memory, which serve the agents of `module`. */
function createWorkers(module: Record<string, unknown>) {
  const started: (AgentWorker & { isStopped: boolean })[] = [];
  const requests: AgentRequest[] = [];
  const createWorker = () => {
    const worker: AgentWorker & { isStopped: boolean } = {
      isStopped: false,
      onmessage: null,
      onerror: null,
      postMessage: (message: AgentRequest) => {
        requests.push(message);
        queueMicrotask(() => scope.onmessage?.({ data: message }));
      },
      terminate: () => {
        worker.isStopped = true;
      },
    };
    const scope: WorkerScope = {
      onmessage: null,
      postMessage: (message) => {
        if (!worker.isStopped) queueMicrotask(() => worker.onmessage?.({ data: message }));
      },
    };
    serveAgents(module, scope);
    started.push(worker);
    return worker;
  };
  return { createWorker, started, requests };
}

const actions: GameCommand[] = [{ type: 'A' }, { type: 'B' }, { type: 'C' }];

function choiceFor(playerId: string, random = createRandom(playerId)) {
  return { playerId, view: { turn: 1 }, actions, random, timeLimit: 5000 };
}

describe('agents in workers', () => {
  it('asks the agent of the same name in a worker, and keeps the worker for the next move', async () => {
    const picker: Agent = { chooseCommand: ({ actions, random }) => random.pick(actions) };
    const { createWorker, started, requests } = createWorkers({ picker });
    const agents = moveToWorkers(new Map([['picker', picker]]), createWorker);
    const random = createRandom('ana');
    const first = await agents.get('picker')?.chooseCommand(choiceFor('ana', random));
    await agents.get('picker')?.chooseCommand(choiceFor('ana', random));
    expect(actions).toContainEqual(first);
    expect(started).toHaveLength(1);
    expect(requests.map(({ agent, timeLimit }) => [agent, timeLimit])).toEqual([
      ['picker', 5000],
      ['picker', 5000],
    ]);
    // The random numbers of the player continue from one move to the next.
    expect(requests[1]?.random).not.toEqual(requests[0]?.random);
  });

  it('stops the worker of a player whose time is over, and starts another for the next move', async () => {
    const slow: Agent = { chooseCommand: () => new Promise<never>(() => undefined) };
    const quick: Agent = { chooseCommand: ({ actions }) => actions.at(0) ?? { type: 'NONE' } };
    const { createWorker, started } = createWorkers({ slow, quick });
    const agents = moveToWorkers(
      new Map([
        ['slow', slow],
        ['quick', quick],
      ]),
      createWorker,
    );
    void agents.get('slow')?.chooseCommand(choiceFor('ana'));
    agents.get('slow')?.cancel?.('ana');
    expect(started[0]?.isStopped).toBe(true);
    await expect(agents.get('quick')?.chooseCommand(choiceFor('boris'))).resolves.toEqual({
      type: 'A',
    });
    expect(started).toHaveLength(2);
  });

  it('gives the error of an agent to the page, and keeps its time limit', async () => {
    const broken: Agent = {
      timeLimit: 9000,
      chooseCommand: () => {
        throw new Error('No idea.');
      },
    };
    const agents = moveToWorkers(
      new Map([['broken', broken]]),
      createWorkers({ broken }).createWorker,
    );
    expect(agents.get('broken')?.timeLimit).toBe(9000);
    await expect(agents.get('broken')?.chooseCommand(choiceFor('ana'))).rejects.toThrow('No idea.');
  });

  it('fails the waiting moves when the worker cannot start', async () => {
    const agent: Agent = { chooseCommand: ({ actions }) => actions.at(0) ?? { type: 'NONE' } };
    const worker = {
      onmessage: null,
      onerror: null as AgentWorker['onerror'],
      postMessage: () => {
        queueMicrotask(() => worker.onerror?.({ message: 'SyntaxError in agents.ts' }));
      },
      terminate: vi.fn(),
    };
    const agents = moveToWorkers(new Map([['agent', agent]]), () => worker);
    await expect(agents.get('agent')?.chooseCommand(choiceFor('ana'))).rejects.toThrow(
      'SyntaxError in agents.ts',
    );
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
