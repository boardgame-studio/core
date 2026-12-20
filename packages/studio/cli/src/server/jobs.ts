import { randomUUID } from 'node:crypto';
import type { z } from '@boardgame-studio/sdk';
import type { Job, JobRequest } from '@boardgame-studio/studio-protocol';
import { Problem } from '@boardgame-studio/studio-project';

export interface JobContext {
  /** Is aborted when the job is cancelled. Pass it on, or check it often. */
  readonly signal: AbortSignal;
  /** Reports how much is done, between 0 and 1. */
  readonly report: (progress: number) => void;
}

/** One kind of work that the Studio can start. */
export interface JobType<Input> {
  readonly inputSchema: z.ZodType<Input>;
  run(input: Input, context: JobContext): Promise<unknown>;
}

/** How many finished jobs stay in the list. */
const KEPT = 20;

/** Runs long work, so that the Studio can watch and cancel it. */
export class JobRunner {
  readonly #types: ReadonlyMap<string, JobType<unknown>>;
  readonly #onChange: (job: Job) => void;
  readonly #jobs = new Map<string, Job>();
  readonly #controllers = new Map<string, AbortController>();

  constructor(
    types: Readonly<Record<string, JobType<unknown>>>,
    onChange: (job: Job) => void = () => undefined,
  ) {
    this.#types = new Map(Object.entries(types));
    this.#onChange = onChange;
  }

  /** From the oldest to the newest. */
  list(): Job[] {
    return [...this.#jobs.values()];
  }

  /** Throws a `Problem` when the type or the input is wrong. */
  start({ type, input }: JobRequest): Job {
    const jobType = this.#types.get(type);
    if (!jobType) throw new Problem(`There is no job of the type "${type}".`);
    const parsed = jobType.inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Problem(`The input of the job is not valid: ${parsed.error.message}`);
    }
    const id = randomUUID();
    const controller = new AbortController();
    const { signal } = controller;
    this.#controllers.set(id, controller);
    const job: Job = { id, type, status: 'running', progress: 0, result: null, error: null };
    this.#set(job);

    const report = (progress: number) => {
      this.#change(id, { progress: Math.min(Math.max(progress, 0), 1) });
    };
    void Promise.resolve()
      .then(() => jobType.run(parsed.data, { signal, report }))
      .then(
        (result) => {
          this.#change(id, { status: 'done', progress: 1, result: result ?? null });
        },
        (error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          this.#change(id, { status: 'failed', error: message });
        },
      )
      .finally(() => {
        this.#controllers.delete(id);
        this.#forgetOld();
      });
    return job;
  }

  /** Returns `false` for an unknown job. A finished job stays as it is. */
  cancel(id: string): boolean {
    this.#change(id, { status: 'cancelled' });
    this.#controllers.get(id)?.abort();
    return this.#jobs.has(id);
  }

  cancelAll(): void {
    for (const id of this.#jobs.keys()) this.cancel(id);
  }

  /** A job changes only while it runs, so a late result cannot replace "cancelled". */
  #change(id: string, changes: Partial<Job>): void {
    const job = this.#jobs.get(id);
    if (job?.status === 'running') this.#set({ ...job, ...changes });
  }

  #set(job: Job): void {
    this.#jobs.set(job.id, job);
    this.#onChange(job);
  }

  #forgetOld(): void {
    const finished = this.list().filter(({ status }) => status !== 'running');
    for (const { id } of finished.slice(0, -KEPT)) this.#jobs.delete(id);
  }
}
