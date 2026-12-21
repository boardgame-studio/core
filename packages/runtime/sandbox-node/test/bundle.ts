import path from 'node:path';
import { build, type Rolldown } from 'vite';
import type { BundleSource } from '@boardgame-studio/runtime-sandbox';

/**
 * Builds the rules and the agents of a test game into two modules without imports, except the
 * agents' import of `./rules.js`, as `bgs build` does. The packages come from their builds, as the
 * worker does.
 */
export async function bundleGame(rules: string, agents?: string): Promise<BundleSource> {
  const entry: Record<string, string> = { rules };
  if (agents !== undefined) entry.agents = agents;
  const output = (await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ['es'], fileName: (_format, name) => `${name}.js` },
      rolldownOptions: { preserveEntrySignatures: 'allow-extension' },
    },
  })) as Rolldown.RolldownOutput | Rolldown.RolldownOutput[];
  const chunks = (Array.isArray(output) ? output : [output]).flatMap(({ output: items }) => items);
  const code = (name: string) => {
    const chunk = chunks.find((item) => item.type === 'chunk' && item.fileName === name);
    return chunk?.type === 'chunk' ? chunk.code : null;
  };
  const rulesCode = code('rules.js');
  if (rulesCode === null)
    throw new Error(`No rules.js among ${chunks.map((c) => c.fileName).join(', ')}.`);
  return {
    contentHash: `test-${path.basename(rules)}-${String(rulesCode.length)}`,
    rules: rulesCode,
    agents: code('agents.js'),
  };
}

/** A bundle written by hand, for the fixtures that try to break the sandbox. */
export function handBundle(
  name: string,
  rules: string,
  agents: string | null = null,
): BundleSource {
  return { contentHash: `hand-${name}`, rules, agents };
}
