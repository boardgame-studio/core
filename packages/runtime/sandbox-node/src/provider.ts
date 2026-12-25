import { Worker } from 'node:worker_threads';
import {
  jsonBytes,
  type BundleSource,
  type DescribeOutcome,
  type ExecutionLimits,
  type FailureCode,
  type GameExecutionProvider,
  type ReportOutcome,
  type ReportRequest,
  type StepFailure,
  type StepOutcome,
  type StepRequest,
} from '@boardgame-studio/runtime-sandbox';
import type { StepMessage, WorkerData } from './worker.js';

export interface NodeProviderOptions {
  /**
   * Keeps one worker for each bundle and runs its steps one after another, as the hosted platform
   * keeps one isolate. With `false`, each step starts a fresh worker. The default is `true`.
   */
  readonly reuse?: boolean;
  /** The heap of a worker, in megabytes. A worker that needs more is stopped. The default is 128. */
  readonly memoryMb?: number;
}

export interface NodeExecutionProvider extends GameExecutionProvider {
  /** Stops every worker. Steps that are still running fail. */
  close(): Promise<void>;
}

/** A step, a report, or `null` for a description. */
type Request = StepRequest | ReportRequest | null;

/** An outcome of any call that failed. */
interface Failed {
  readonly ok: false;
  readonly failure: StepFailure;
}

/** The built worker. The tests run the sources, so the worker comes from `dist` in both cases. */
const WORKER_URL = new URL(
  import.meta.url.endsWith('.ts') ? '../dist/worker.js' : './worker.js',
  import.meta.url,
);

/**
 * Runs steps in worker threads. The deadline is measured on the wall clock from the moment the
 * worker receives the step, so a busy computer stops a step earlier than its CPU time would.
 *
 * A worker thread shares the process with the host. It has no environment variables, cannot import
 * anything, and has no network globals, but it is not a security boundary like an isolate on
 * another machine. It suits local and self-hosted servers.
 */
export function createNodeProvider(options: NodeProviderOptions = {}): NodeExecutionProvider {
  const { reuse = true, memoryMb = 128 } = options;
  const sandboxes = new Map<string, Sandbox>();

  const run = async <Outcome>(
    bundle: BundleSource,
    request: Request,
    limits: ExecutionLimits,
  ): Promise<Outcome | Failed> => {
    if (!reuse) {
      const sandbox = new Sandbox(bundle, memoryMb);
      try {
        return await sandbox.run<Outcome>(request, limits);
      } finally {
        await sandbox.stop();
      }
    }
    let sandbox = sandboxes.get(bundle.contentHash);
    if (sandbox === undefined || sandbox.stopped) {
      sandbox = new Sandbox(bundle, memoryMb);
      sandboxes.set(bundle.contentHash, sandbox);
    }
    return sandbox.run<Outcome>(request, limits);
  };

  /** Runs a request that is not too large. */
  const send = async <Outcome>(
    bundle: BundleSource,
    request: StepRequest | ReportRequest,
    limits: ExecutionLimits,
  ): Promise<Outcome | Failed> => {
    const size = jsonBytes(request);
    if (size === null || size > limits.inputBytes) {
      return fail(
        'EXECUTION_LIMIT',
        `The request has more than ${String(limits.inputBytes)} bytes.`,
      );
    }
    return run<Outcome>(bundle, request, limits);
  };

  return {
    name: 'node-worker',
    step: (bundle, request, limits) => send<StepOutcome>(bundle, request, limits),
    report: (bundle, request, limits) => send<ReportOutcome>(bundle, request, limits),
    describe: (bundle, limits) => run<DescribeOutcome>(bundle, null, limits),
    async close() {
      const all = [...sandboxes.values()];
      sandboxes.clear();
      await Promise.all(all.map((sandbox) => sandbox.stop()));
    },
  };
}

/** One worker with one bundle. It runs one step at a time. */
class Sandbox {
  readonly #worker: Worker;
  #queue: Promise<unknown> = Promise.resolve();
  #settle: ((outcome: unknown) => void) | null = null;
  /** The output limit of the step that runs now. */
  #outputBytes = 0;
  #stopped = false;

  constructor(bundle: BundleSource, memoryMb: number) {
    const workerData: WorkerData = {
      rules: bundle.rules,
      bots: bundle.bots,
      metrics: bundle.metrics ?? null,
      tutorial: bundle.tutorial ?? null,
    };
    this.#worker = new Worker(WORKER_URL, {
      workerData,
      env: {},
      execArgv: [],
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: memoryMb, stackSizeMb: 4 },
    });
    // The game may not log; what it writes is dropped, so it cannot fill the host's memory.
    this.#worker.stdout.resume();
    this.#worker.stderr.resume();
    this.#worker.unref();
    this.#worker.on('message', (text: unknown) => {
      this.#finish(parse(text, this.#outputBytes));
    });
    this.#worker.on('error', (error: Error & { code?: string }) => {
      const limit = error.code === 'ERR_WORKER_OUT_OF_MEMORY';
      this.#stopped = true;
      this.#finish(
        fail(
          limit ? 'EXECUTION_LIMIT' : 'EXECUTION_ERROR',
          limit ? 'The step ran out of memory.' : error.message,
        ),
      );
    });
    this.#worker.on('exit', () => {
      this.#stopped = true;
      this.#finish(fail('EXECUTION_ERROR', 'The sandbox stopped during the step.'));
    });
  }

  get stopped(): boolean {
    return this.#stopped;
  }

  run<Outcome>(request: Request, limits: ExecutionLimits): Promise<Outcome | Failed> {
    const turn = this.#queue.then(() => this.#runNow<Outcome>(request, limits));
    this.#queue = turn.catch(() => undefined);
    return turn;
  }

  async stop(): Promise<void> {
    this.#stopped = true;
    await this.#worker.terminate();
  }

  #runNow<Outcome>(request: Request, limits: ExecutionLimits): Promise<Outcome | Failed> {
    if (this.#stopped) {
      return Promise.resolve(fail('EXECUTION_ERROR', 'The sandbox stopped before the step.'));
    }
    return new Promise<Outcome | Failed>((resolve) => {
      const timer = setTimeout(() => {
        this.#stopped = true;
        void this.#worker.terminate();
        this.#finish(
          fail('EXECUTION_TIMEOUT', `The step took longer than ${String(limits.cpuMs)} ms.`),
        );
      }, limits.cpuMs);
      this.#settle = (outcome) => {
        clearTimeout(timer);
        this.#worker.unref();
        // The caller checks what the sandbox sent before it uses anything of it.
        resolve(outcome as Outcome | Failed);
      };
      this.#outputBytes = limits.outputBytes;
      this.#worker.ref();
      const message: StepMessage = { request, limits };
      this.#worker.postMessage(message);
    });
  }

  #finish(outcome: unknown): void {
    const settle = this.#settle;
    this.#settle = null;
    settle?.(outcome);
  }
}

/** The worker sends JSON text, so nothing but plain data can come out of it. */
function parse(text: unknown, outputBytes: number): unknown {
  if (typeof text !== 'string')
    return fail('INVALID_RESULT', 'The sandbox sent something other than text.');
  // A character takes at least one byte, so this never refuses a result within the limit. The
  // outcome wraps the result in a few more characters, which `checkStepResult` counts exactly.
  if (text.length > outputBytes + 1_000) {
    return fail('EXECUTION_LIMIT', `The result has more than ${String(outputBytes)} bytes.`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return fail('INVALID_RESULT', 'The sandbox sent text that is not JSON.');
  }
}

function fail(code: FailureCode, message: string): Failed {
  return { ok: false, failure: { code, message } };
}
