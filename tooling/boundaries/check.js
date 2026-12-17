import { existsSync, globSync } from 'node:fs';
import path from 'node:path';
import { cruise } from 'dependency-cruiser';
import { layers } from './layers.js';
import { forbidden } from './rules.js';

/** Returns one readable message for each forbidden import below the given folder. */
export async function findViolations(baseDir) {
  const sources = globSync('{apps,packages}/**/src', {
    cwd: baseDir,
    exclude: (name) => /(^|[\\/])(node_modules|dist)$/.test(name),
  });
  return [...findUnregisteredPackages(baseDir), ...(await findForbiddenImports(baseDir, sources))];
}

function findUnregisteredPackages(baseDir) {
  return globSync('packages/*', { cwd: baseDir })
    .map((folder) => folder.split(path.sep).join('/'))
    .filter(
      (folder) =>
        !['packages/game-examples', 'packages/plugins'].includes(folder) && !(folder in layers),
    )
    .filter((folder) => existsSync(path.join(baseDir, folder, 'src')))
    .map(
      (folder) =>
        `unregistered-package: ${folder}\n  Add it to tooling/boundaries/layers.js and decide what it may import.`,
    );
}

async function findForbiddenImports(baseDir, sources) {
  if (sources.length === 0) return [];
  const { output } = await cruise(
    sources,
    {
      baseDir,
      validate: true,
      ruleSet: { forbidden },
      doNotFollow: { path: '(^|/)(node_modules|dist)/' },
      // Also check imports that only bring in types.
      tsPreCompilationDeps: true,
    },
    { exportsFields: ['exports'], conditionNames: ['import', 'types', 'default'] },
  );
  const comments = new Map(forbidden.map((rule) => [rule.name, rule.comment]));
  return output.summary.violations.map(
    ({ rule, from, to }) => `${rule.name}: ${from} -> ${to}\n  ${comments.get(rule.name)}`,
  );
}

if (import.meta.main) {
  const violations = await findViolations(path.resolve(import.meta.dirname, '../..'));
  for (const violation of violations) console.error(violation);
  if (violations.length > 0) process.exitCode = 1;
  else console.log('Package boundaries are respected.');
}
