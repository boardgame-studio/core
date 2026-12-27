import {
  createSession,
  createSoundControl,
  type BrowserHost,
  type GameRenderer,
  type Refusal,
  type RendererUpdate,
  type RunningRenderer,
  type SoundVolumes,
  type TerminalHost,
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
  /** How loud the player wants effects and music. The default is silent. */
  readonly sound?: SoundVolumes;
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
  /** The IDs of those commands, in the same order. */
  readonly commandIds: readonly string[];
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
  /**
   * Refuses a command, as the core does. The refusal names the newest command with that value that
   * the renderer sent, or an ID that the renderer never made.
   */
  readonly refuse: (command: Command, refusal?: Partial<Refusal>) => void;
  /** Waits for the next command of the renderer. */
  readonly nextCommand: () => Promise<Command>;
  readonly stop: () => Promise<void>;
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What every host gives a renderer, besides the place where it shows the match. */
interface Reports {
  readonly reportNotice: (message: string) => void;
  readonly reportError: (error: unknown) => void;
}

/** Starts a renderer with a host that `createHost` makes, and drives it as a test does. */
async function connect<View, Command, Event, Host>(
  renderer: GameRenderer<View, Command, Event, Host>,
  createHost: (reports: Reports) => Host,
  shownTimeout: number,
): Promise<Omit<RendererHarness<View, Command, Event>, 'element'>> {
  const commands: Command[] = [];
  const commandIds: string[] = [];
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
    commandIds.push(message.commandId);
    const offered = last?.revision === message.revision ? last.actions : [];
    if (!offered.some((action) => isSame(action, command))) illegalCommands.push(command);
    commandWaiters.shift()?.(command);
  });
  const host = createHost({
    reportNotice: (message) => notices.push(message),
    reportError: (error) => errors.push(error),
  });
  const running: RunningRenderer = await renderer.start(host, link.session);

  return {
    commands,
    commandIds,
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
        remainingMs: null,
        commandId: null,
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
      const index = commands.findLastIndex((sent) => isSame(sent, command));
      link.deliver({
        type: 'refused',
        commandId: commandIds[index] ?? 'never-sent',
        command,
        refusal: { source: 'rules', code: 'REFUSED', message: 'Refused by the test.', ...refusal },
      });
    },
    nextCommand: () =>
      new Promise((resolve) => {
        commandWaiters.push(resolve);
      }),
    stop: () => running.stop(),
  };
}

/** Starts a renderer for a test. Call `update` to show it something. */
export async function startRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, BrowserHost>,
  {
    element,
    assets = {},
    label = 'Game',
    animationSpeed = 1,
    sound,
    shownTimeout = 5000,
  }: HarnessOptions = {},
): Promise<RendererHarness<View, Command, Event>> {
  const target = element ?? createTarget();
  const harness = await connect(
    renderer,
    (reports): BrowserHost => ({
      element: target,
      label,
      assets,
      getAnimationSpeed: () => animationSpeed,
      sound: createSoundControl(sound).sound,
      ...reports,
    }),
    shownTimeout,
  );
  const { stop } = harness;
  return Object.defineProperties(harness, {
    element: { value: target },
    stop: {
      value: async () => {
        await stop();
        if (!element) target.remove();
      },
    },
  }) as RendererHarness<View, Command, Event>;
}

export interface TerminalHarnessOptions {
  /** How many characters fit on a line. The default is 80. */
  readonly columns?: number;
  /** How long `update` waits for `shown`, in milliseconds. */
  readonly shownTimeout?: number;
}

/** A host for a renderer in a terminal, driven by a test: it types lines, and keeps the output. */
export interface TerminalHarness<View, Command, Event> extends Omit<
  RendererHarness<View, Command, Event>,
  'element'
> {
  /** Everything that the renderer wrote. */
  readonly output: string;
  /** Types a line, as the player does. */
  readonly type: (line: string) => void;
  /** Resolves when the renderer waits for a line that nobody has typed yet. */
  readonly waitForInput: () => Promise<void>;
}

/** Starts a renderer for a terminal, without a terminal. */
export async function startTerminalRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, TerminalHost>,
  { columns = 80, shownTimeout = 5000 }: TerminalHarnessOptions = {},
): Promise<TerminalHarness<View, Command, Event>> {
  let output = '';
  const typed: string[] = [];
  let reader: ((line: string | null) => void) | null = null;
  const inputWaiters: (() => void)[] = [];
  const harness = await connect(
    renderer,
    (reports): TerminalHost => ({
      columns,
      write: (text) => {
        output += text;
      },
      readLine: () =>
        new Promise((resolve) => {
          const line = typed.shift();
          if (line !== undefined) {
            resolve(line);
            return;
          }
          reader = resolve;
          for (const wake of inputWaiters.splice(0)) wake();
        }),
      ...reports,
    }),
    shownTimeout,
  );
  const { stop } = harness;
  return Object.defineProperties(harness, {
    output: { get: () => output },
    type: {
      value: (line: string) => {
        const read = reader;
        reader = null;
        if (read) read(line);
        else typed.push(line);
      },
    },
    waitForInput: {
      value: () =>
        new Promise<void>((resolve) => {
          if (reader) resolve();
          else inputWaiters.push(resolve);
        }),
    },
    stop: {
      value: async () => {
        const read = reader;
        reader = null;
        read?.(null);
        await stop();
      },
    },
  }) as TerminalHarness<View, Command, Event>;
}

/**
 * The text of the picture. Styles and scripts are not part of it, and neither are announcements for
 * screen readers, which say what happened, as animations do.
 */
function readPicture(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement;
  const hidden = 'style, script, [aria-live="polite"], [aria-live="assertive"]';
  for (const node of copy.querySelectorAll(hidden)) node.remove();
  return copy.textContent.replace(/\s+/g, ' ').trim();
}

function createTarget(): HTMLElement {
  const target = document.createElement('div');
  target.style.width = '1000px';
  target.style.height = '700px';
  target.style.position = 'relative';
  document.body.append(target);
  return target;
}

/** The checks that hold for every host. They stop the renderer at the end. */
async function runChecks<View, Command, Event>(
  harness: Omit<RendererHarness<View, Command, Event>, 'element'>,
  updates: readonly UpdateInput<View, Command, Event>[],
  readText: (() => string) | null = null,
): Promise<void> {
  for (const input of updates) await harness.update(input);
  // Every update is a snapshot: without its events, the same picture.
  const animated = updates.findLast((input) => (input.events ?? []).length > 0);
  if (readText && animated) {
    const revision = (harness.last?.revision ?? 0) + 1;
    await harness.update({ ...animated, revision });
    const withEvents = readText();
    await harness.update({ ...animated, events: [], revision: revision + 1 });
    const withoutEvents = readText();
    if (withEvents !== withoutEvents) {
      throw new Error(
        `The renderer shows other text for an update without its events. Every update is a snapshot (docs/CLIENTS.md).\nWith events: ${withEvents}\nWithout: ${withoutEvents}`,
      );
    }
  }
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
}

/**
 * The checks of the protocol for a renderer: it reports each update as shown, shows the same text
 * for an update with and without its events (announcements for screen readers aside), survives a
 * refused command, and leaves nothing behind when it stops. `updates` are views of the game, from a test
 * or a recorded match, such as `getPlayerUpdates` of the core testkit gives. Rejects with the
 * first problem.
 */
export async function checkRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, BrowserHost>,
  updates: readonly UpdateInput<View, Command, Event>[],
  options: HarnessOptions = {},
): Promise<void> {
  const element = createTarget();
  try {
    await runChecks(await startRenderer(renderer, { ...options, element }), updates, () =>
      readPicture(element),
    );
    if (element.childNodes.length > 0) {
      throw new Error('The renderer left elements behind after it stopped.');
    }
  } finally {
    element.remove();
  }
}

/**
 * The checks of the protocol for a renderer in a terminal: it reports each update as shown, and
 * survives a refused command and a jump back. Rejects with the first problem.
 */
export async function checkTerminalRenderer<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, TerminalHost>,
  updates: readonly UpdateInput<View, Command, Event>[],
  options: TerminalHarnessOptions = {},
): Promise<void> {
  await runChecks(await startTerminalRenderer(renderer, options), updates);
}
