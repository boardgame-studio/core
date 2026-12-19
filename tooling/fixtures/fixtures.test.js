import { readdirSync } from 'node:fs';
import path from 'node:path';
import {
  findEffectProblems,
  findModelProblems,
  walkNodes,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { folderOf } from '../workspace.js';
import { allNodes } from './all-nodes.js';
import { createGameFixtures } from './games.js';

const root = path.resolve(import.meta.dirname, '../..');
const folder = path.join(root, folderOf(root, 'presentation-contract'), 'fixtures');
const fixtures = { 'all-nodes': allNodes, ...createGameFixtures() };

/** After a change that you want, run `pnpm test fixtures -u` and review the new files. */
describe('presentation fixtures', () => {
  it.each(Object.entries(fixtures))(
    '%s matches its file and the contract',
    async (name, fixture) => {
      const { previous, model, effect } = fixture;
      expect(previous ? findModelProblems(previous) : []).toEqual([]);
      expect(findModelProblems(model)).toEqual([]);
      expect(effect ? findEffectProblems(effect, previous, model) : []).toEqual([]);
      await expect(`${JSON.stringify(fixture, null, 2)}\n`).toMatchFileSnapshot(
        path.join(folder, `${name}.json`),
      );
    },
  );

  it('have no file without a source', () => {
    const files = Object.keys(fixtures).map((name) => `${name}.json`);
    expect(
      readdirSync(folder)
        .filter((name) => name !== 'assets')
        .sort(),
    ).toEqual(files.sort());
  });

  it('contain every kind of node and effect', () => {
    const nodes = new Set([...walkNodes(allNodes.model)].map(({ kind }) => kind));
    expect([...nodes].sort()).toEqual(
      ['button', 'card', 'container', 'group', 'shape', 'sprite', 'table', 'text'].sort(),
    );
    const effects = JSON.stringify(allNodes.effect);
    for (const kind of ['move', 'fade', 'flip', 'highlight', 'wait', 'sequence', 'parallel']) {
      expect(effects).toContain(`"kind":"${kind}"`);
    }
  });
});
