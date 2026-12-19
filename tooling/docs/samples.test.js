import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { listPackages } from '../workspace.js';

const root = path.resolve(import.meta.dirname, '../..');

/** Joins all TypeScript samples, because later samples build on earlier ones. */
function readSamples(file) {
  const text = readFileSync(path.join(root, file), 'utf8');
  return [...text.matchAll(/^```ts\n(.*?)^```$/gms)].map(([, code]) => code).join('\n');
}

function typeCheck(code) {
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'samples-')));
  try {
    const file = path.join(folder, 'samples.mts');
    writeFileSync(file, code);
    const config = path.join(root, 'tooling/typescript/core.json');
    const { options } = ts.parseJsonConfigFileContent(
      ts.readConfigFile(config, ts.sys.readFile).config,
      ts.sys,
      path.dirname(config),
    );
    const program = ts.createProgram([file], {
      ...options,
      composite: false,
      noEmit: true,
      paths: Object.fromEntries(
        listPackages(root).map(({ name, folder }) => [
          name,
          [path.join(root, folder, 'src/index.ts')],
        ]),
      ),
    });
    return ts
      .getPreEmitDiagnostics(program)
      .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'));
  } finally {
    rmSync(folder, { recursive: true });
  }
}

describe('documentation samples', { timeout: 30_000 }, () => {
  it('in GAME_SDK.md pass the type check', () => {
    const samples = readSamples('docs/GAME_SDK.md');
    expect(samples).toContain('defineGame({');
    expect(typeCheck(samples)).toEqual([]);
  });

  it('in PRESENTATION_CONTRACT.md pass the type check', () => {
    const samples = readSamples('docs/PRESENTATION_CONTRACT.md');
    expect(samples).toContain('GamePresentationAdapter<');
    expect(typeCheck(samples)).toEqual([]);
  });

  it('are really checked', () => {
    const samples = readSamples('docs/GAME_SDK.md');
    const broken = samples.replace("id: 'tic-tac-toe'", 'id: 1');
    expect(broken).not.toBe(samples);
    expect(typeCheck(broken)).toHaveLength(1);
  });
});
