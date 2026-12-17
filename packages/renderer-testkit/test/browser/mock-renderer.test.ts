import type { PresentationFixture } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { conformanceChecks, MockRenderer, type RendererSubject } from '../../src/index.js';

const fixtures = import.meta.glob<PresentationFixture>(
  '../../../presentation-contract/fixtures/*.json',
  { eager: true, import: 'default' },
);

function createSubject(target: HTMLElement): RendererSubject {
  const find = (id: string) => target.querySelector<HTMLElement>(`[data-node="${id}"]`);
  const click = (id: string) => {
    find(id)?.click();
    return Promise.resolve();
  };
  return {
    renderer: new MockRenderer(),
    isShown: (id) => find(id)?.checkVisibility() === true,
    click,
    async drag(id, targetId) {
      await click(id);
      await click(targetId);
    },
  };
}

describe('the mock renderer', () => {
  it.each(conformanceChecks)('$name', async ({ run }) => {
    await run(createSubject, fixtures);
  });
});

describe('the conformance checks', () => {
  /** Runs all checks with a renderer that has a mistake, and returns the names of the failures. */
  async function findFailures(change: (subject: RendererSubject) => RendererSubject) {
    const failures: string[] = [];
    for (const { name, run } of conformanceChecks) {
      await run((target) => change(createSubject(target)), fixtures).catch(() =>
        failures.push(name),
      );
    }
    return failures;
  }

  it('find a renderer that ignores effects', async () => {
    const failures = await findFailures((subject) => {
      const { renderer } = subject;
      const render = renderer.render.bind(renderer);
      renderer.render = (model) => render(model);
      return subject;
    });
    expect(failures).toEqual(['ends an effect with the new model', 'can skip an effect']);
  });

  it('find a renderer that leaves something behind', async () => {
    const failures = await findFailures((subject) => {
      subject.renderer.destroy = () => Promise.resolve();
      return subject;
    });
    expect(failures).toEqual(['leaves nothing behind']);
  });

  it('find a renderer that reports nothing', async () => {
    const failures = await findFailures((subject) => {
      subject.renderer.onIntent = () => () => undefined;
      return subject;
    });
    expect(failures).toContain('reports every intent that the model offers');
  });
});
