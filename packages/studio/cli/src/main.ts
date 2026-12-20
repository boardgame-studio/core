#!/usr/bin/env node
import { Problem } from '@boardgame-studio/studio-project';
import { run } from './run.js';

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Problem ? error.message : error);
  process.exitCode = 1;
}
