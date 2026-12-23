/**
 * The entry of a sandbox worker. It loads one bundle, then runs the steps it receives, one at a
 * time. Before it loads the bundle, it takes away what the bundle must not reach: every import but
 * the bundle's own two modules, the environment, `process`, and the network globals. `Buffer`
 * stays, because Node.js loads data URLs with it, and it reaches nothing outside the worker.
 */
import { registerHooks } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';
import {
  describeBundle,
  executeStepSafely,
  type BundleModules,
  type ExecutionLimits,
} from '@boardgame-studio/runtime-sandbox';

export interface WorkerData {
  readonly rules: string;
  readonly bots: string | null;
}

/** A step to run, or `null` to describe the game. */
export interface StepMessage {
  readonly request: unknown;
  readonly limits: ExecutionLimits;
}

const port = parentPort;
if (port === null) throw new Error('This module runs only as a worker.');
const { rules, bots } = workerData as WorkerData;

const toUrl = (source: string) =>
  `data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`;
const rulesUrl = toUrl(rules);
// The bots import the rules by a relative path, which a data URL cannot resolve. The same URL
// gives the same module instance, so the bots and the step share the rules.
const botsUrl =
  bots === null ? null : toUrl(bots.replaceAll(/(["'])\.\/rules\.js\1/g, JSON.stringify(rulesUrl)));
const allowed = new Set([rulesUrl, ...(botsUrl === null ? [] : [botsUrl])]);

// The worker's own imports are loaded by now, so from here on only the bundle imports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!allowed.has(specifier)) {
      throw new Error(`A game bundle may not import "${specifier.slice(0, 100)}".`);
    }
    return nextResolve(specifier, context);
  },
});

const HIDDEN = [
  'process',
  'fetch',
  'Request',
  'Response',
  'Headers',
  'FormData',
  'WebSocket',
  'EventSource',
  'BroadcastChannel',
  'MessageChannel',
  'MessagePort',
  'navigator',
];
for (const name of HIDDEN) {
  Object.defineProperty(globalThis, name, {
    value: undefined,
    writable: false,
    configurable: false,
  });
}

let modules: Promise<BundleModules> | undefined;
const load = async (): Promise<BundleModules> => ({
  rules: (await import(rulesUrl)) as Record<string, unknown>,
  bots: botsUrl === null ? undefined : ((await import(botsUrl)) as Record<string, unknown>),
});

port.on('message', ({ request, limits }: StepMessage) => {
  void (async () => {
    let text: string;
    try {
      modules ??= load();
      const outcome =
        request === null
          ? describeBundle(await modules)
          : await executeStepSafely(await modules, request, limits);
      text = JSON.stringify(outcome);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      text = JSON.stringify({
        ok: false,
        failure: { code: 'EXECUTION_ERROR', message: message.slice(0, 2_000) },
      });
    }
    port.postMessage(text);
  })();
});
