/** Prints the dist-tag of a release: the prerelease tag of Changesets, or `latest`. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const file = path.resolve(import.meta.dirname, '../../.changeset/pre.json');
const pre = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
console.log(pre?.mode === 'pre' ? pre.tag : 'latest');
