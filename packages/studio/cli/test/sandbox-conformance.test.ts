import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkConformance,
  createInProcessProvider,
  playCase,
  type ConformanceCase,
} from '@boardgame-studio/runtime-sandbox';
import { createNodeProvider } from '@boardgame-studio/runtime-sandbox-node';
import { buildGame } from '../src/build/build-game.js';
import { importModule } from '../src/build/load-bundle.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

/** The reference games to play, with the bot that plays every seat but the first. */
const GAMES: readonly [name: string, bot: string | null][] = [
  ['gem-rivals', 'greedy'],
  ['ne-ljuti-se-covece', null],
  ['hearts', null],
];

/** Where each bundle was built, by its content hash, so the reference can import its files. */
const folders = new Map<string, string>();

async function buildCase(name: string, bot: string | null, seed: string): Promise<ConformanceCase> {
  const folder = createFolder();
  copyGame(name, folder);
  const { folder: out, manifest } = await buildGame(folder);
  folders.set(manifest.contentHash, out);
  const read = (file: string) => readFileSync(path.join(out, file), 'utf8');
  const players = Array.from(
    { length: manifest.players.min },
    (_, index) => `p${String(index + 1)}`,
  );
  return {
    name: `${name} (${seed})`,
    bundle: {
      contentHash: manifest.contentHash,
      rules: read(manifest.rules),
      bots: manifest.bots === null ? null : read(manifest.bots),
    },
    game: { id: manifest.id, version: manifest.rulesVersion },
    setup: { players, seed },
    bots: bot === null ? {} : Object.fromEntries(players.slice(1).map((id) => [id, bot])),
  };
}

describe('the Node provider with reference games', () => {
  it('plays every bundle byte for byte as the reference', { timeout: 180_000 }, async () => {
    const cases: ConformanceCase[] = [];
    for (const [name, bot] of GAMES) cases.push(await buildCase(name, bot, 'conformance'));

    const reference = createInProcessProvider(async ({ contentHash }) => {
      const out = folders.get(contentHash) ?? '';
      const bots = cases.find((item) => item.bundle.contentHash === contentHash)?.bundle.bots;
      return {
        rules: await importModule(path.join(out, 'rules.js')),
        bots: bots == null ? undefined : await importModule(path.join(out, 'bots.js')),
      };
    });
    const provider = createNodeProvider();
    try {
      const report = await checkConformance({ provider, reference, cases });
      expect(report.failures).toEqual([]);
      // Each match runs to its end, so the suite compares whole matches.
      for (const item of cases) {
        const transcript = await playCase(provider, item);
        expect(transcript.length, item.name).toBeGreaterThan(5);
        expect(transcript.at(-1), item.name).toMatch(/"result":\{/);
      }
    } finally {
      await provider.close();
    }
  });
});
