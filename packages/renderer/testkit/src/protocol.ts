import {
  createSession,
  type BrowserHost,
  type GameRenderer,
  type Refusal,
  type RendererUpdate,
  type RunningRenderer,
} from '@boardgame-studio/renderer-protocol';

/** What a test gives for an update. The rest has defaults, and the revision counts up. */
export type UpdateInput<View, Command, Event> = Pick<RendererUpdate<View, Command, Event>, 'view'> &
  Partial<Omit<RendererUpdate<View, Command, Event>, 'type' | 'view'>>;

export interface HarnessOptions {
  /** Where the renderer draws. The default is a new element of 1000 × 700 in the page. */
  readonly element?: HTMLElement;
  readonly assets?: Readonly<Record<string, string>>;
  readonly label?: string;
  /** How fast animations run. A test can make them almost instant. */
  readonly animationSpeed?: number;
  /** How long `update` waits for `shown`, in milliseconds. */
  readonly shownTimeout?: number;
}

/**
 * A host for one renderer of the protocol, driven by a test: it sends updates by hand, and keeps
 * what the renderer sends. No rules run.
 */
export interface RendererHarness<View, Command, Event> {
  readonly element: HTMLElement;
  /** The commands that the renderer sent, in order. */
  readonly commands: readonly Command[];
  /** Commands that were not among the actions of the update that the renderer had. */
  readonly illegalCommands: readonly Command[];
  /** The revisions that the renderer reported as shown. */
  readonly shown: readonly number[];
  readonly notices: readonly string[];
  readonly errors: readonly unknown[];
  /** The newest update. */
  readonly last: RendererUpdate<View, Command, Event> | null;
  /** Sends an update, and waits until the renderer reports it as shown. */
  readonly update: (input: UpdateInput<View, Command, Event>) => Promise<void>;
  /** Refuses a command, as the core does. */
  readonly refuse: (command: Command, refusal?: Partial<Refusal>) => void;
  /** Waits for the next command of the renderer. */
  readonly nextCommand: () => Promise<Command>;
  readonly stop: () => Promise<void>;
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Starts a renderer for a test. Call `update` to show it something. */
export async function startRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, BrowserHost>,
  {
    element,
    assets = {},
    label = 'Game',
    animationSpeed = 1,
    shownTimeout = 5000,
  }: HarnessOptions = {},
): Promise<RendererHarness<View, Command, Event>> {
  const target = element ?? createTarget();
  const commands: Command[] = [];
  const illegalCommands: Command[] = [];
  const shown: number[] = [];
  const notices: string[] = [];
  const errors: unknown[] = [];
  const shownWaiters = new Map<number, () => void>();
  const commandWaiters: ((command: Command) => void)[] = [];
  let last: RendererUpdate<View, Command, Event> | null = null;

  const link = createSession<View, Command, Event>((message) => {
    if (message.type === 'shown') {
      shown.push(message.revision);
      shownWaiters.get(message.revision)?.();
      shownWaiters.delete(message.revision);
      return;
    }
    const command = message.command;
    commands.push(command);
    const offered = last?.revision === message.revision ? last.actions : [];
    if (!offered.some((action) => isSame(action, command))) illegalCommands.push(command);
    commandWaiters.shift()?.(command);
  });
  const host: BrowserHost = {
    element: target,
    label,
    assets,
    getAnimationSpeed: () => animationSpeed,
    reportNotice: (message) => notices.push(message),
    reportError: (error) => errors.push(error),
  };
  const running: RunningRenderer = await renderer.start(host, link.session);

  return {
    element: target,
    commands,
    illegalCommands,
    shown,
    notices,
    errors,
    get last() {
      return last;
    },
    async update(input) {
      const playerId = input.playerId ?? last?.playerId ?? 'p1';
      const update: RendererUpdate<View, Command, Event> = {
        type: 'update',
        playerId,
        revision: input.revision ?? (last ? last.revision + 1 : 0),
        actions: [],
        events: [],
        activePlayers: [],
        result: null,
        names: last?.names ?? {},
        deadline: null,
        ...input,
      };
      last = update;
      const isShown = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(
            new Error(`The renderer did not report revision ${String(update.revision)} as shown.`),
          );
        }, shownTimeout);
        shownWaiters.set(update.revision, () => {
          clearTimeout(timer);
          resolve();
        });
      });
      link.deliver(update);
      await isShown;
    },
    refuse(command, refusal = {}) {
      link.deliver({
        type: 'refused',
        command,
        refusal: { source: 'rules', code: 'REFUSED', message: 'Refused by the test.', ...refusal },
      });
    },
    nextCommand: () =>
      new Promise((resolve) => {
        commandWaiters.push(resolve);
      }),
    async stop() {
      await running.stop();
      if (!element) target.remove();
    },
  };
}

function createTarget(): HTMLElement {
  const target = document.createElement('div');
  target.style.width = '1000px';
  target.style.height = '700px';
  target.style.position = 'relative';
  document.body.append(target);
  return target;
}

/**
 * The checks of the protocol for a renderer: it reports each update as shown, survives a refused
 * command, and leaves nothing behind when it stops. `updates` are views of the game, from a test
 * or a recorded match. Rejects with the first problem.
 */
export async function checkRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, BrowserHost>,
  updates: readonly UpdateInput<View, Command, Event>[],
  options: HarnessOptions = {},
): Promise<void> {
  const element = createTarget();
  try {
    const harness = await startRenderer(renderer, { ...options, element });
    for (const input of updates) await harness.update(input);
    const refused = updates.flatMap((input) => input.actions ?? [])[0];
    if (refused !== undefined) harness.refuse(refused);
    const first = updates[0];
    // A jump back, as in a replay, after the refusal.
    if (first) {
      const revision = harness.last ? harness.last.revision + 1 : 0;
      await harness.update({ ...first, events: [], revision });
    }
    if (harness.errors.length > 0)
      throw new Error('The renderer reported an error.', { cause: harness.errors[0] });
    await harness.stop();
    if (element.childNodes.length > 0) {
      throw new Error('The renderer left elements behind after it stopped.');
    }
  } finally {
    element.remove();
  }
}
