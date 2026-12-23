import { describe, expect, it } from 'vitest';
import { parseManifest } from '../src/index.js';

const minimal = {
  manifestVersion: 1,
  name: 'Hearts',
  description: 'Avoid hearts and the queen of spades.',
  platform: '^0.1.0',
  rules: 'src/rules/index.ts',
};

describe('parseManifest', () => {
  it('accepts a minimal manifest and fills in the defaults', () => {
    expect(parseManifest(minimal)).toEqual({
      ok: true,
      manifest: {
        ...minimal,
        clients: [],
        plugins: [],
        guides: [],
        capabilities: [],
        tags: [],
      },
    });
  });

  it('accepts every field', () => {
    const complete = {
      ...minimal,
      manifestVersion: 3,
      id: 'hearts',
      $schema: 'https://example.com/schema.json',
      clients: [
        { name: 'HTML', kind: 'browser', module: 'client/dom/src/index.ts' },
        { name: 'Cards', kind: 'browser', package: '@my-game/cards' },
        { name: 'Terminal', kind: 'terminal', package: 'my-game-terminal' },
      ],
      bots: 'src/bots/index.ts',
      assets: 'assets',
      plugins: ['@boardgame-studio/plugin-playing-cards', 'my-dice'],
      guides: [{ title: 'Rules', file: 'docs/rules.md' }],
      capabilities: ['hidden-information', 'simultaneous-turns'],
      tags: ['cards', 'trick-taking'],
    };
    expect(parseManifest(complete)).toEqual({ ok: true, manifest: complete });
  });

  it.each(['1.2.3', '^1.2.0', '~1.2', '1.x', '>=1.0.0 <3.0.0', '^1.0.0 || ^2.0.0', '1.0.0-beta.1'])(
    'accepts the platform range %s',
    (platform) => {
      expect(parseManifest({ ...minimal, platform }).ok).toBe(true);
    },
  );

  it.each([
    ['platform', 'latest'],
    ['platform', ''],
    ['rules', '/etc/passwd'],
    ['rules', '../other/index.ts'],
    ['rules', 'src/../../other.ts'],
    ['rules', './src/index.ts'],
    ['rules', 'C:\\game\\index.ts'],
    ['rules', 'https://example.com/rules.js'],
    ['name', '  '],
    ['manifestVersion', 5],
    ['id', 'Hearts'],
    ['clients', [{ name: 'Table', kind: 'browser' }]],
    ['clients', [{ name: 'Table', kind: 'browser', module: 'a.ts', package: 'a' }]],
    ['clients', [{ name: 'Table', kind: 'phone', module: 'a.ts' }]],
    ['clients', [{ name: 'Table', kind: 'browser', module: '../a.ts' }]],
    [
      'clients',
      [
        { name: 'Table', kind: 'browser', module: 'a.ts' },
        { name: 'Table', kind: 'browser', module: 'b.ts' },
      ],
    ],
    ['renderers', [{ name: 'Table', kind: 'browser', module: 'a.ts' }]],
    ['plugins', ['../my-dice']],
    ['plugins', ['my-dice', 'my-dice']],
    ['guides', [{ title: 'Rules', file: 'docs/rules.pdf' }]],
    ['guides', [{ title: 'Rules', file: '../rules.md' }]],
    ['guides', [{ title: '', file: 'rules.md' }]],
    ['capabilities', ['teleportation']],
    ['tags', ['Trick Taking']],
  ])('names the field when %s is %j', (field, value) => {
    const result = parseManifest({ ...minimal, [field]: value });
    expect(result.ok ? '' : result.message).toContain(`at ${field}`);
  });

  it.each([2, 3])('accepts version %i with the ID of the game', (manifestVersion) => {
    const result = parseManifest({ ...minimal, manifestVersion, id: 'hearts' });
    expect(result).toMatchObject({ ok: true, manifest: { manifestVersion, id: 'hearts' } });
  });

  it.each([2, 3])('needs the ID in version %i', (manifestVersion) => {
    const result = parseManifest({ ...minimal, manifestVersion });
    expect(result.ok ? '' : result.message).toContain('This version of game.json needs "id"');
  });

  it('asks for version 3 when version 1 has an ID', () => {
    const result = parseManifest({ ...minimal, id: 'hearts' });
    expect(result.ok ? '' : result.message).toContain('Set "manifestVersion" to 3');
  });

  it('reads `agents` of the versions before 3 as `bots`', () => {
    const old = { ...minimal, manifestVersion: 2, id: 'hearts', agents: 'src/agents.ts' };
    const result = parseManifest(old);
    expect(result).toMatchObject({ ok: true, manifest: { bots: 'src/agents.ts' } });
    expect(result.ok && 'agents' in result.manifest).toBe(false);

    const renamed = parseManifest({ ...old, manifestVersion: 3 });
    expect(renamed.ok ? '' : renamed.message).toContain('The field "agents" is now called "bots".');
    const early = parseManifest({ ...minimal, bots: 'src/bots.ts' });
    expect(early.ok ? '' : early.message).toContain('Set "manifestVersion" to 3 to use "bots".');
  });

  it('lets version 4 leave out the parts, and keeps its new fields out of the others', () => {
    const { rules, ...short } = { ...minimal, manifestVersion: 4, id: 'hearts' };
    const result = parseManifest({ ...short, defaultClient: 'Pixi' });
    expect(result).toEqual({
      ok: true,
      manifest: { ...short, defaultClient: 'Pixi', plugins: [], capabilities: [], tags: [] },
    });
    expect(parseManifest({ ...short, rules }).ok).toBe(true);
    const messageOf = (changes: object) => {
      const other = parseManifest({ ...minimal, manifestVersion: 3, id: 'hearts', ...changes });
      return other.ok ? '' : other.message;
    };
    expect(messageOf({ rules: undefined })).toContain('Expected the path of the rules');
    expect(parseManifest({ ...short, version: '1.20.0' }).ok).toBe(true);
    for (const version of ['1.2', '01.2.0', '1.2.0-beta', 'v1.2.0', 1]) {
      expect(parseManifest({ ...short, version }).ok).toBe(false);
    }
    expect(messageOf({ version: '1.2.0' })).toContain('to 4 to use "version"');
    for (const field of ['defaultClient', 'cover', 'background']) {
      expect(messageOf({ [field]: 'a.png' })).toContain(
        `Set "manifestVersion" to 4 to use "${field}".`,
      );
    }
  });

  it('says that the old field "renderers" is now "clients"', () => {
    const result = parseManifest({ ...minimal, renderers: [] });
    expect(result.ok ? '' : result.message).toContain(
      'The field "renderers" is now called "clients".',
    );
  });

  it('reports every problem in readable text', () => {
    const result = parseManifest({
      manifestVersion: 1,
      platform: '^1.0.0',
      rules: '..',
      nmae: 'X',
    });
    expect(result.ok ? '' : result.message).toMatchInlineSnapshot(`
      "✖ Unrecognized key: "nmae"
      ✖ Invalid input: expected string, received undefined
        → at name
      ✖ Invalid input: expected string, received undefined
        → at description
      ✖ Expected a path inside the project, such as "src/rules/index.ts".
        → at rules"
    `);
  });

  it('rejects a file that does not contain an object', () => {
    expect(parseManifest(null).ok).toBe(false);
    expect(parseManifest([]).ok).toBe(false);
  });
});
