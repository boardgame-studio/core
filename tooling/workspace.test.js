import { existsSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { listPackages } from './workspace.js';

const root = path.resolve(import.meta.dirname, '..');

/** The folders that a TypeScript configuration of the root refers to. */
function references(file) {
  const { config } = ts.readConfigFile(path.join(root, file), ts.sys.readFile);
  return new Set(config.references.map((reference) => reference.path));
}

const packages = listPackages(root);

describe('the workspace', () => {
  it('has one folder for each package name', () => {
    const names = packages.map(({ name }) => name);
    expect(names).toEqual([...new Set(names)]);
  });

  it('builds every package that has a TypeScript project', () => {
    const all = references('tsconfig.json');
    const build = references('tsconfig.build.json');
    for (const { folder } of packages) {
      if (!existsSync(path.join(root, folder, 'tsconfig.json'))) continue;
      expect(all, `tsconfig.json misses ${folder}`).toContain(folder);
      const ships = folder.startsWith('packages/');
      if (ships) expect(build, `tsconfig.build.json misses ${folder}`).toContain(folder);
      if (existsSync(path.join(root, folder, 'test/tsconfig.json'))) {
        expect(all, `tsconfig.json misses ${folder}/test`).toContain(`${folder}/test`);
      }
    }
  });

  it('refers only to folders that exist', () => {
    for (const file of ['tsconfig.json', 'tsconfig.build.json']) {
      for (const reference of references(file)) {
        // A reference is a folder with a tsconfig.json, or a file, such as the second project of a
        // plugin level that needs other libraries.
        const config = reference.endsWith('.json')
          ? reference
          : path.join(reference, 'tsconfig.json');
        expect(existsSync(path.join(root, config)), `${file}: ${reference}`).toBe(true);
      }
    }
  });
});
