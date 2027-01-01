/** Checks the packages that the core publishes to npm and GitHub Packages (#149). */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const REPOSITORY = 'git+https://github.com/boardgame-studio/core.git';
/** Packages of the workspace that are never on npm. `studio-pages` is a file on GitHub (#280). */
const PAGES = '@boardgame-studio/studio-pages';
const PRIVATE = ['@boardgame-studio/core-test-games', PAGES];

const read = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const folders = globSync('{packages/*,packages/*/*,plugins/*}/package.json', { cwd: root })
  .filter((file) => !file.includes('/template/'))
  .map((file) => path.dirname(file).split(path.sep).join('/'))
  .sort();
const all = folders.map((folder) => ({ folder, json: read(`${folder}/package.json`) }));
const published = all.filter(({ json }) => !json.private);
const license = readFileSync(path.join(root, 'LICENSE'), 'utf8');

describe('the published packages', () => {
  it('are every package except the private ones', () => {
    expect(published.length).toBeGreaterThan(10);
    for (const { json } of all) {
      expect(json.private === true, json.name).toBe(PRIVATE.includes(json.name));
    }
  });

  it.each(published.map(({ folder, json }) => [json.name, folder, json]))(
    '%s says where it comes from, and carries its licence and a README',
    (_name, folder, json) => {
      expect(json.license).toBe('MIT');
      expect(json.repository).toEqual({ type: 'git', url: REPOSITORY, directory: folder });
      expect(json.publishConfig).toEqual({ access: 'public' });
      expect(json.files).toContain('dist');
      expect(json.description).toMatch(/\S/);
      expect(readFileSync(path.join(root, folder, 'LICENSE'), 'utf8')).toBe(license);
      expect(existsSync(path.join(root, folder, 'README.md'))).toBe(true);
    },
  );

  it('bring the guides for designers, for AIDA in the Studio', () => {
    const cli = 'packages/studio/cli';
    expect(read(`${cli}/package.json`).files).toContain('guides');
    for (const name of ['GAME_SDK.md', 'CLIENTS.md', 'PLUGINS.md', 'ACCESSIBILITY.md']) {
      const guide = readFileSync(path.join(root, cli, 'guides', name), 'utf8');
      expect(guide, name).toBe(readFileSync(path.join(root, 'docs', name), 'utf8'));
    }
  });

  it('share one version', () => {
    expect(new Set(published.map(({ json }) => json.version)).size).toBe(1);
  });

  it('has the same version in the file of studio-pages, which needs them', () => {
    const pages = all.find(({ json }) => json.name === PAGES);
    expect(pages?.json.version).toBe(published[0]?.json.version);
  });

  it('depend on no private package, which nobody could install', () => {
    for (const { json } of published) {
      expect(Object.keys(json.dependencies ?? {}).filter((name) => PRIVATE.includes(name))).toEqual(
        [],
      );
    }
  });

  it('name their own version wherever a file names the platform (#1)', () => {
    const range = `^${published[0]?.json.version}`;
    for (const { folder } of published.filter(({ folder }) =>
      existsSync(path.join(root, folder, 'plugin.json')),
    )) {
      expect(read(`${folder}/plugin.json`).platform, folder).toBe(range);
    }
    const engine = readFileSync(path.join(root, 'packages/core/engine/src/saved-match.ts'), 'utf8');
    expect(engine).toContain(`ENGINE_VERSION = '${published[0]?.json.version}'`);
  });

  it('are all in the fixed group of Changesets', () => {
    const [group] = read('.changeset/config.json').fixed;
    const patterns = group.map((pattern) => new RegExp(`^${pattern.replace('*', '.*')}$`));
    for (const { json } of published) {
      expect(
        patterns.some((pattern) => pattern.test(json.name)),
        json.name,
      ).toBe(true);
    }
  });
});
