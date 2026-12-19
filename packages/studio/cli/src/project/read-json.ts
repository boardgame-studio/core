import { readFileSync } from 'node:fs';
import { Problem } from '../problem.js';

export function readJsonFile(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Problem(`${file} is not valid JSON: ${message}`);
  }
}
