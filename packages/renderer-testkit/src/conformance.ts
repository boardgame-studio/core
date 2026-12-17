import {
  listOfferedIntents,
  walkNodes,
  type GamePresentationModel,
  type GameRenderer,
  type InteractionIntent,
  type PresentationEffect,
  type PresentationFixture,
} from '@boardgame-studio/presentation-contract';

/** A renderer with the hands and the eyes of a player. */
export interface RendererSubject {
  readonly renderer: GameRenderer<HTMLElement>;
  /** Says whether the player can see a node that has an interaction or a label. */
  isShown(nodeId: string): boolean;
  /** Clicks a node, also when it is disabled. */
  click(nodeId: string): Promise<void>;
  drag(nodeId: string, targetId: string): Promise<void>;
}

/** Creates a renderer that is not mounted yet. `target` is empty and has a size. */
export type RendererSubjectFactory = (target: HTMLElement) => RendererSubject;

export interface ConformanceCheck {
  readonly name: string;
  /** Rejects when the renderer breaks the contract. */
  readonly run: (
    create: RendererSubjectFactory,
    fixtures: Readonly<Record<string, PresentationFixture>>,
  ) => Promise<void>;
}

const SIZE = { width: 600, height: 400 };

/** Has one node for each kind of intent. */
const model: GamePresentationModel = {
  version: 1,
  revision: 1,
  world: {
    camera: { bounds: { x: 0, y: 0, width: 400, height: 200 } },
    children: [
      createSquare('square', 50, { activate: true }),
      createSquare('marked', 150, { select: { selected: false } }),
      createSquare('piece', 250, { drag: { targets: ['target'] } }),
      createSquare('target', 350),
      {
        kind: 'button',
        id: 'board-button',
        text: 'On the board',
        x: 200,
        y: 20,
        width: 140,
        height: 30,
        interaction: { activate: true },
      },
    ],
  },
  screen: {
    panels: [
      {
        kind: 'container',
        id: 'controls',
        layout: 'row',
        anchor: 'bottom',
        gap: 20,
        children: [
          { kind: 'button', id: 'pass', text: 'Pass', interaction: { activate: true } },
          {
            kind: 'button',
            id: 'disabled',
            text: 'Disabled',
            interaction: { activate: true, disabled: true },
          },
        ],
      },
    ],
  },
};

/** The model after a move: one node is gone, and one is new. */
const next: GamePresentationModel = {
  ...model,
  revision: 2,
  world: {
    ...model.world,
    children: [
      createSquare('square', 80, { activate: true }),
      createSquare('new', 150, { activate: true }),
    ],
  },
};

const slowEffect: PresentationEffect = {
  kind: 'parallel',
  effects: [
    { kind: 'move', nodeId: 'square', duration: 60_000 },
    { kind: 'fade', nodeId: 'new', duration: 60_000 },
    { kind: 'fade', nodeId: 'piece', duration: 60_000 },
    { kind: 'highlight', nodeId: 'pass', duration: 60_000 },
  ],
};
const shortEffect: PresentationEffect = { kind: 'move', nodeId: 'square', duration: 500 };

function createSquare(
  id: string,
  x: number,
  interaction?: NonNullable<GamePresentationModel['world']['children'][number]['interaction']>,
): GamePresentationModel['world']['children'][number] {
  return {
    kind: 'shape',
    id,
    label: id,
    x,
    y: 100,
    form: { type: 'rectangle', width: 80, height: 80 },
    fill: '#4f8a8b',
    ...(interaction && { interaction }),
  };
}

/**
 * What every renderer must do. The checks use no test framework, so a renderer in another
 * repository can use them with its own.
 */
export const conformanceChecks: readonly ConformanceCheck[] = [
  check('mounts into its target, and only once', async ({ target, renderer }) => {
    await renderer.mount(target);
    expect(target.childNodes.length > 0, 'The target is still empty.');
    await expectFailure(() => renderer.mount(target), 'a second mount');
  }),

  check('refuses a model before the mount', async ({ renderer }) => {
    await expectFailure(() => renderer.render(model), 'a model before the mount');
  }),

  check('shows everything that the player can use in each fixture', async (subject, fixtures) => {
    const { renderer, target } = subject;
    await renderer.mount(target);
    const all = Object.entries(fixtures);
    expect(all.length > 0, 'There are no fixtures.');
    for (const [name, { screen, previous, model: current }] of all) {
      renderer.resize(screen);
      for (const picture of previous ? [previous, current] : [current]) {
        await renderer.render(picture);
        expectUsable(subject, picture, `the fixture "${name}"`);
      }
    }
  }),

  check('replaces the old model', async (subject) => {
    const { renderer, target } = subject;
    await renderer.mount(target);
    await renderer.render(model);
    expectUsable(subject, model, 'the first model');
    await renderer.render(next);
    expectUsable(subject, next, 'the second model');
    expectGone(subject, model, next);
    await renderer.render(model);
    expectUsable(subject, model, 'the first model again');
    expectGone(subject, next, model);
  }),

  check('reports every intent that the model offers', async (subject) => {
    const { renderer, target } = subject;
    const intents = listen(renderer);
    await renderer.mount(target);
    await renderer.render(model);
    for (const intent of listOfferedIntents(model)) {
      await perform(subject, intent);
      expectEqual(intents.splice(0), [intent], `The intents after ${intent.type}`);
      await renderer.render(model);
    }
    // After a drop and the same model again, the piece is back and can be used.
    await subject.drag('piece', 'target');
    expect(intents.length === 1, 'A dropped node cannot be dragged again after the next model.');
  }),

  check('reports nothing that the model does not offer', async (subject) => {
    const { renderer, target } = subject;
    const intents = listen(renderer);
    await renderer.mount(target);
    await renderer.render(model);
    await subject.click('disabled');
    await subject.click('target');
    await subject.drag('piece', 'square');
    expectEqual(intents, [], 'The intents');
  }),

  check('reports to every listener until it is removed', async (subject) => {
    const { renderer, target } = subject;
    const first: InteractionIntent[] = [];
    const remove = renderer.onIntent((intent) => first.push(intent));
    const second = listen(renderer);
    await renderer.mount(target);
    await renderer.render(model);
    await subject.click('square');
    remove();
    await subject.click('square');
    expectEqual([first.length, second.length], [1, 2], 'The number of reports');
  }),

  check('ends an effect with the new model', async (subject) => {
    const { renderer, target } = subject;
    await renderer.mount(target);
    await renderer.render(model);
    const animation = watch(renderer.render(next, shortEffect));
    expect(!(await animation.isDone()), 'The promise resolved before the end of the effect.');
    await animation.promise;
    expectUsable(subject, next, 'the model after the effect');
    expectGone(subject, model, next);
  }),

  check('can skip an effect', async (subject) => {
    const { renderer, target } = subject;
    await renderer.mount(target);
    renderer.skipEffects();
    await renderer.render(model);
    const animation = watch(renderer.render(next, slowEffect));
    expect(!(await animation.isDone()), 'The promise resolved before the end of the effect.');
    renderer.skipEffects();
    expect(await animation.isDone(), 'The promise did not resolve after skipEffects().');
    expectUsable(subject, next, 'the model after the skipped effect');
    expectGone(subject, model, next);
  }),

  check('ends an effect when a newer model arrives', async (subject) => {
    const { renderer, target } = subject;
    const intents = listen(renderer);
    await renderer.mount(target);
    await renderer.render(model);
    const animation = watch(renderer.render(next, slowEffect));
    await renderer.render({ ...model, revision: 3 });
    expect(await animation.isDone(), 'The promise of the older model did not resolve.');
    expectUsable(subject, model, 'the newest model');
    expectGone(subject, next, model);
    await subject.click('square');
    expect(intents.length === 1, 'The newest model cannot be used.');
  }),

  check('changes its size before, during, and after the mount', async (subject) => {
    const { renderer, target } = subject;
    const intents = listen(renderer);
    const getSize = () => {
      const { width = 0, height = 0 } = target.firstElementChild?.getBoundingClientRect() ?? {};
      return [width, height];
    };
    const mounting = renderer.mount(target);
    renderer.resize({ width: 500, height: 300 });
    await mounting;
    await renderer.render(model);
    expectEqual(getSize(), [500, 300], 'The size after the mount');
    renderer.resize({ width: 320, height: 480 });
    expectEqual(getSize(), [320, 480], 'The size after a change');
    expectUsable(subject, model, 'the model with another size');
    await subject.click('square');
    await subject.click('pass');
    expect(intents.length === 2, 'The model cannot be used after a change of the size.');
  }),

  check('leaves nothing behind', async ({ renderer, target }) => {
    await renderer.mount(target);
    await renderer.render(model);
    const animation = watch(renderer.render(next, slowEffect));
    await renderer.destroy();
    expect(await animation.isDone(), 'The promise of the running effect did not resolve.');
    expect(target.childNodes.length === 0, 'The target is not empty.');
    await renderer.destroy();
    await expectFailure(() => renderer.render(model), 'a model after destroy()');
    await expectFailure(() => renderer.mount(target), 'a mount after destroy()');
  }),

  check('can be destroyed without a mount', async ({ renderer }) => {
    await renderer.destroy();
  }),
];

/** Creates the renderer, and removes it also after a failure. */
function check(
  name: string,
  test: (
    subject: RendererSubject & { readonly target: HTMLElement },
    fixtures: Readonly<Record<string, PresentationFixture>>,
  ) => Promise<void>,
): ConformanceCheck {
  return {
    name,
    async run(create, fixtures) {
      const target = document.createElement('div');
      target.style.cssText = `position: fixed; top: 0; left: 0; width: ${SIZE.width}px; height: ${SIZE.height}px`;
      document.body.append(target);
      const subject = create(target);
      try {
        await test(Object.assign(subject, { target }), fixtures);
      } finally {
        await subject.renderer.destroy();
        target.remove();
      }
    },
  };
}

function perform(subject: RendererSubject, intent: InteractionIntent): Promise<void> {
  return intent.type === 'drag-end'
    ? subject.drag(intent.nodeId, intent.targetId)
    : subject.click(intent.nodeId);
}

function listen(renderer: GameRenderer<HTMLElement>): InteractionIntent[] {
  const intents: InteractionIntent[] = [];
  renderer.onIntent((intent) => intents.push(intent));
  return intents;
}

function watch(promise: Promise<void>): {
  readonly promise: Promise<void>;
  isDone(): Promise<boolean>;
} {
  let isDone = false;
  const end = () => {
    isDone = true;
  };
  promise.then(end, end);
  return {
    promise,
    async isDone() {
      await new Promise((resolve) => setTimeout(resolve));
      return isDone;
    },
  };
}

function expect(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function expectEqual(actual: unknown, expected: unknown, name: string): void {
  const [found, wanted] = [JSON.stringify(actual), JSON.stringify(expected)];
  expect(found === wanted, `${name}: expected ${wanted}, but got ${found}.`);
}

/** The failure can be an exception or a rejected promise. */
async function expectFailure(action: () => Promise<void>, name: string): Promise<void> {
  try {
    await action();
  } catch {
    return;
  }
  throw new Error(`The renderer accepted ${name}.`);
}

function expectUsable(subject: RendererSubject, picture: GamePresentationModel, name: string) {
  const ids = listOfferedIntents(picture).map(({ nodeId }) => nodeId);
  const missing = [...new Set(ids)].filter((id) => !subject.isShown(id));
  expect(missing.length === 0, `In ${name}, the player cannot see ${missing.join(', ')}.`);
}

/** Checks that nodes disappear that only the older model has. */
function expectGone(
  subject: RendererSubject,
  older: GamePresentationModel,
  newer: GamePresentationModel,
): void {
  const current = new Set([...walkNodes(newer)].map(({ id }) => id));
  const rest = [...walkNodes(older)].filter(({ id }) => !current.has(id) && subject.isShown(id));
  expect(rest.length === 0, `Old nodes are still visible: ${rest.map(({ id }) => id).join(', ')}.`);
}
