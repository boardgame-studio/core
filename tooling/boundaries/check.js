import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cruise } from 'dependency-cruiser';
import { listPackages, shortName } from '../workspace.js';
import { layers } from './layers.js';
import { createForbidden } from './rules.js';

/** Returns one readable message for each forbidden import below the given folder. */
export async function findViolations(baseDir) {
  const sources = globSync('{apps,packages,plugins}/**/src', {
    cwd: baseDir,
    exclude: (name) => /(^|[\\/])(node_modules|dist)$/.test(name),
  });
  const packages = listPackages(baseDir);
  return [
    ...findUnregisteredPackages(baseDir, packages),
    ...(await findForbiddenImports(baseDir, sources, packages)),
  ];
}

/** Every package of the platform needs a decision about what it may import. */
function findUnregisteredPackages(baseDir, packages) {
  return packages
    .filter(({ folder }) => folder.startsWith('packages/'))
    .filter(({ folder }) => !folder.startsWith('packages/game-examples/'))
    .filter(({ name }) => !(shortName(name) in layers))
    .filter(({ folder }) => existsSync(path.join(baseDir, folder, 'src')))
    .map(
      ({ name, folder }) =>
        `unregistered-package: ${folder} (${name})\n  Add it to tooling/boundaries/layers.js and decide what it may import.`,
    );
}

/** A plugin is a package with a plugin.json, whatever its name and its folder. */
function findPlugins(baseDir, packages) {
  return packages.flatMap(({ folder }) => {
    const file = path.join(baseDir, folder, 'plugin.json');
    if (!existsSync(file)) return [];
    const { levels } = JSON.parse(readFileSync(file, 'utf8'));
    return [{ folder, levels: Array.isArray(levels) ? levels : [] }];
  });
}

async function findForbiddenImports(baseDir, sources, packages) {
  if (sources.length === 0) return [];
  const forbidden = createForbidden(
    new Map(packages.map(({ name, folder }) => [shortName(name), folder])),
    findPlugins(baseDir, packages),
  );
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
