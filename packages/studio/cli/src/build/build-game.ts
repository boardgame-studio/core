import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { build, searchForWorkspaceRoot, type InlineConfig, type Plugin, type Rolldown } from 'vite';
import {
  BUNDLE_MANIFEST,
  BUNDLE_VERSION,
  contentOfBundle,
  describeOptions,
  listUnusedPlaces,
  nameBundle,
  type BundleManifest,
  type GameFacts,
  type GameManifest,
} from '@boardgame-studio/sdk';
import {
  getVersionFolder,
  hashBytes,
  inspectFolder,
  listAssets,
  listBundleFiles,
  Problem,
  readProject,
  sortRecord,
  type InstalledRenderer,
  type Project,
} from '@boardgame-studio/studio-project';
import {
  nextVersionFacts,
  readVersionFacts,
  SourceFiles,
  writeBuildSource,
  type BuildSource,
  type VersionFacts,
} from './build-source.js';
import { gamePeers } from './game-peers.js';
import { readAnalytics } from './read-analytics.js';
import { sandboxCheck } from './sandbox-check.js';
import { checkGame, type LoadedGame } from '@boardgame-studio/studio-protocol';
import { importModule, loadBundle, playBundle, toProblem } from './load-bundle.js';
import { OWN_SETTINGS } from '../vite-base.js';

export interface BuildOptions {
  /** Where the bundle goes. The default is the folder of its version, such as `.bgs/0.3.0/build`. */
  readonly out?: string | undefined;
  /** Shows what the build does. The default writes nothing. */
  readonly log?: (line: string) => void;
  /**
   * Chooses the version of the build, as soon as the rules are built and say what changed since the
   * build before. The default is the version in `game.json`.
   */
  readonly chooseVersion?: (
    facts: GameFacts,
    before: VersionFacts | undefined,
  ) => Promise<string | undefined>;
}

export interface BuildResult {
  readonly folder: string;
  readonly manifest: BundleManifest;
  /** Such as `hearts@3+0a1b2c3d4e5f`. */
  readonly name: string;
}

/** Where a build is made before it moves to the folder of its version, which it learns on the way. */
const UNFINISHED = '.bgs/unfinished-build';

/**
 * Builds a game bundle (docs/decisions/bundles.md): the rules and the bots as modules without imports, the clients,
 * the assets, and `manifest.json` with the hash of every file. Then it loads the bundle and plays a
 * match with it. The same sources give the same bytes. Without `out`, the build goes to the folder of
 * its version, and `build-source.json` beside it says which source it used. A build that fails leaves
 * the one before as it is. Throws a `Problem` that says what is wrong.
 */
export async function buildGame(folder: string, options: BuildOptions = {}): Promise<BuildResult> {
  const project = readProject(folder);
  if (options.out !== undefined) {
    const out = path.resolve(options.out);
    prepareFolder(out);
    try {
      return (await buildInto(out, project, options)).result;
    } catch (error) {
      // Half a bundle would look like files of someone else to the next build.
      if (!existsSync(path.join(out, BUNDLE_MANIFEST))) {
        rmSync(out, { recursive: true, force: true });
      }
      throw error;
    }
  }
  const unfinished = path.join(project.folder, UNFINISHED);
  rmSync(unfinished, { recursive: true, force: true });
  mkdirSync(unfinished, { recursive: true });
  try {
    const { result, source } = await buildInto(unfinished, project, options);
    const place = getVersionFolder(project.folder, result.manifest.version);
    const target = path.join(place, 'build');
    mkdirSync(place, { recursive: true });
    rmSync(target, { recursive: true, force: true });
    renameSync(unfinished, target);
    writeBuildSource(place, source);
    return { ...result, folder: target };
  } finally {
    rmSync(unfinished, { recursive: true, force: true });
  }
}

async function buildInto(
  out: string,
  project: Project,
  options: BuildOptions,
): Promise<{ readonly result: BuildResult; readonly source: BuildSource }> {
  const log = options.log ?? (() => undefined);
  log(describeParts(project.manifest));
  for (const note of inspectFolder(project.folder).notes) log(`Note: ${note}`);
  const source = new SourceFiles(project.folder);
  source.add(path.join(project.folder, 'game.json'));

  log(`Building the rules${project.manifest.bots === undefined ? '' : ' and the bots'}…`);
  await buildRules(project, out, source);
  // The rules know their version, how many players they need, and the options.
  const { game } = await loadRules(project, out);
  const facts: GameFacts = {
    players: { min: game.players.min, max: game.players.max },
    rulesVersion: game.version,
    optionsSchema: describeOptions(game.optionsSchema),
  };
  const before = readVersionFacts(project.folder);
  const version = options.chooseVersion
    ? await options.chooseVersion(facts, before)
    : project.manifest.version;
  if (project.manifest.manifestVersion === 4 && version === undefined) {
    log('Note: The game has no version. Add one to game.json, such as "version": "0.1.0".');
  }
  if (project.manifest.metrics !== undefined) {
    log('Building the metrics…');
    await buildModule(project, 'metrics', project.manifest.metrics, out, source);
  }
  if (project.manifest.tutorial !== undefined) {
    log('Building the tutorial…');
    await buildModule(project, 'tutorial', project.manifest.tutorial, out, source);
  }
  const clients = [];
  const folders = new Set<string>();
  for (const renderer of project.renderers) {
    const name = toFolderName(renderer.name, folders);
    log(`Building the client "${renderer.name}"…`);
    await buildClient(project, renderer, path.join(out, 'clients', name), source);
    clients.push({ name: renderer.name, kind: renderer.kind, entry: `clients/${name}/index.js` });
  }
  const assets = copyAssets(project, out, source);
  for (const note of findLargeAssets(project)) log(`Note: ${note}`);
  const guides = project.manifest.guides.map(({ title, file }) => {
    const target = `assets/guides/${file}`;
    copyInto(path.join(project.folder, file), path.join(out, target));
    source.add(path.join(project.folder, file));
    return { title, file: target };
  });

  // Now, so that an edit during the match below does not look built.
  const sourceFiles = source.hash();
  const files = sortRecord(
    Object.fromEntries(
      listBundleFiles(out).map((file) => [file, hashBytes(readFileSync(path.join(out, file)))]),
    ),
  );
  const { manifest: gameManifest, plugins } = project;
  // The images are assets too, so the bundle has them already.
  const imageOf = (file: string | undefined) => {
    const id = Object.entries(listAssets(project)).find(
      ([, asset]) => asset.plugin === null && asset.path === file,
    )?.[0];
    return id === undefined ? null : (assets[id] ?? null);
  };
  const content: Omit<BundleManifest, 'contentHash'> = {
    bundleVersion: BUNDLE_VERSION,
    id: game.id,
    ...(version === undefined ? {} : { version }),
    rulesVersion: facts.rulesVersion,
    name: gameManifest.name,
    description: gameManifest.description,
    players: facts.players,
    platform: gameManifest.platform,
    plugins: plugins.map(({ manifest: plugin, packageName, version }) => ({
      id: plugin.id,
      package: packageName,
      version,
    })),
    rules: 'rules.js',
    bots: gameManifest.bots === undefined ? null : 'bots.js',
    ...(gameManifest.metrics === undefined ? {} : { metrics: 'metrics.js' }),
    ...(gameManifest.tutorial === undefined ? {} : { tutorial: 'tutorial.js' }),
    clients,
    assets,
    cover: imageOf(gameManifest.cover),
    background: imageOf(gameManifest.background),
    guides,
    ...(gameManifest.colors === undefined ? {} : { colors: gameManifest.colors }),
    capabilities: gameManifest.capabilities,
    tags: gameManifest.tags,
    files,
  };
  const manifest: BundleManifest = {
    ...content,
    contentHash: hashBytes(contentOfBundle(content)),
  };
  writeFileSync(path.join(out, BUNDLE_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);

  // What a host does with the bundle: check it, load it and play.
  log('Playing a match with the bundle…');
  const loaded = await loadBundle(out);
  // It is not in the bundle, but a mistake in it must not wait for the first report.
  await readAnalytics(project.folder, loaded.metrics);
  log(await playBundle(loaded.game, loaded.bots, loaded.metrics));
  if (loaded.tutorial) {
    log('Playing the tutorial…');
    log(await playBundle(loaded.tutorial.game, new Map()));
  }
  return {
    result: { folder: out, manifest, name: nameBundle(manifest) },
    source: {
      version: 1,
      contentHash: manifest.contentHash,
      files: sourceFiles,
      folders: [
        ...(gameManifest.assets === undefined ? [] : [gameManifest.assets]),
        ...listUnusedPlaces(gameManifest),
      ],
      compareWith: nextVersionFacts(before, version === undefined ? undefined : { version, facts }),
    },
  };
}

/** A player waits for a file of more megabytes than this on a phone. */
const LARGE_ASSET = 5;

/** Music without compression is the usual reason. */
function findLargeAssets(project: Project): string[] {
  return Object.values(listAssets(project)).flatMap(({ plugin, path: file }) => {
    const size = statSync(path.join(plugin?.folder ?? project.folder, file)).size / 1_000_000;
    if (size <= LARGE_ASSET) return [];
    const isRaw = ['.wav', '.aif', '.aiff', '.flac'].includes(path.extname(file).toLowerCase());
    const advice = isRaw
      ? ' Save the sound as .mp3 or .ogg to make it about ten times smaller.'
      : '';
    return [
      `${plugin ? `${plugin.packageName}/${file}` : file} has ${size.toFixed(1)} MB, and every player loads it.${advice}`,
    ];
  });
}

/** What the build found, so that a part in a wrong place does not go unnoticed. */
function describeParts({
  bots,
  metrics,
  tutorial,
  assets,
  cover,
  background,
  clients,
  guides,
}: GameManifest): string {
  const names = (list: readonly string[]) => list.map((name) => `"${name}"`).join(', ');
  const parts = [
    'rules',
    ...(bots === undefined ? [] : ['bots']),
    ...(metrics === undefined ? [] : ['metrics']),
    ...(tutorial === undefined ? [] : ['tutorial']),
    ...(assets === undefined ? [] : ['assets']),
    ...(cover === undefined ? [] : ['cover']),
    ...(background === undefined ? [] : ['background']),
    clients.length === 0 ? 'no clients' : `clients ${names(clients.map(({ name }) => name))}`,
    ...(guides.length === 0 ? [] : [`guides ${names(guides.map(({ title }) => title))}`]),
  ];
  return `Found: ${parts.join(', ')}.`;
}

/**
 * Empties the folder of the bundle. A folder with other files is not a bundle, so it stays, and the
 * build stops.
 */
function prepareFolder(out: string): void {
  if (existsSync(out)) {
    const entries = readdirSync(out);
    if (entries.length > 0 && !entries.includes(BUNDLE_MANIFEST)) {
      throw new Problem(
        `${out} is not empty and is not a game bundle, so the build leaves it as it is. Choose another folder with --out.`,
      );
    }
    rmSync(out, { recursive: true, force: true });
  }
  mkdirSync(out, { recursive: true });
}

/** The same settings for every build, so that the same sources give the same bytes. */
function configure(project: Project, outDir: string, config: InlineConfig): InlineConfig {
  return {
    ...config,
    ...OWN_SETTINGS,
    root: project.folder,
    publicDir: false,
    mode: 'production',
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 100_000,
      target: 'es2024',
      ...config.build,
    },
  };
}

async function buildRules(project: Project, out: string, source: SourceFiles): Promise<void> {
  const { folder, manifest } = project;
  const rules = path.join(folder, manifest.rules);
  const entry: Record<string, string> = { rules };
  const bots = manifest.bots === undefined ? null : path.join(folder, manifest.bots);
  if (bots !== null) entry.bots = bots;
  const output = await runBuild(
    configure(project, out, {
      plugins: [
        source.plugin(),
        sandboxCheck(folder),
        gamePeers(searchForWorkspaceRoot(folder), () => [rules]),
        ...(bots === null ? [] : [loadAfterRules(bots, rules)]),
      ],
      build: {
        minify: false,
        lib: { entry, formats: ['es'], fileName: (_format, name) => `${name}.js` },
        rolldownOptions: {
          // The bots import the rules, so the code that both use stays in `rules.js`.
          preserveEntrySignatures: 'allow-extension',
          // Module comments name paths from here, so the bytes do not depend on the shell.
          cwd: folder,
        },
      },
    }),
  );
  for (const chunk of output) {
    if (chunk.type !== 'chunk') continue;
    const allowed = chunk.fileName === 'bots.js' ? ['rules.js'] : [];
    const extra = [...chunk.imports, ...chunk.dynamicImports].filter(
      (name) => !allowed.includes(name),
    );
    if (!['rules.js', 'bots.js'].includes(chunk.fileName) || extra.length > 0) {
      throw new Problem(
        `The rules or the bots load code with import(), and a bundle holds them as single modules. Import the code at the top of the module instead.`,
      );
    }
  }
  refuseStyles(output, 'The rules');
}

/**
 * The metrics and the tutorial are modules of their own, with a copy of the code that they use from
 * the rules. They work with plain data of a match, so nothing depends on sharing it.
 */
async function buildModule(
  project: Project,
  name: 'metrics' | 'tutorial',
  file: string,
  out: string,
  source: SourceFiles,
): Promise<void> {
  const { folder } = project;
  const entry = path.join(folder, file);
  const output = await runBuild(
    configure(project, out, {
      plugins: [
        source.plugin(),
        sandboxCheck(folder),
        gamePeers(searchForWorkspaceRoot(folder), () => [entry]),
      ],
      build: {
        minify: false,
        lib: { entry: { [name]: entry }, formats: ['es'], fileName: () => `${name}.js` },
        rolldownOptions: { cwd: folder, output: { codeSplitting: false } },
      },
    }),
  );
  refuseStyles(output, `The ${name}`);
}

/**
 * Makes the bots import the rules, also when their code does not. Otherwise code that both use, such
 * as the SDK, could not stay in `rules.js`, and the bundle would get a third module.
 */
function loadAfterRules(bots: string, rules: string): Plugin {
  const isFile = (id: string, file: string) => path.normalize(id.replace(/\?.*$/, '')) === file;
  return {
    name: 'bgs:load-after-rules',
    transform(code, id) {
      if (isFile(id, bots)) return { code: `${code}\nimport ${JSON.stringify(rules)};`, map: null };
      return isFile(id, rules) ? { code, map: null, moduleSideEffects: true } : null;
    },
  };
}

async function buildClient(
  project: Project,
  renderer: InstalledRenderer,
  out: string,
  source: SourceFiles,
): Promise<void> {
  const { folder } = project;
  const entry = renderer.specifier.startsWith('/')
    ? path.join(folder, renderer.specifier)
    : (renderer.entry ?? renderer.specifier);
  const isTerminal = renderer.kind === 'terminal';
  // The client's own folder holds its copies of the peers; the game folder is the fallback.
  const anchors = [...(path.isAbsolute(entry) ? [entry] : []), path.join(folder, 'package.json')];
  const output = await runBuild(
    configure(project, out, {
      plugins: [source.plugin(), gamePeers(searchForWorkspaceRoot(folder), () => anchors)],
      build: {
        lib: {
          entry: { index: entry },
          formats: ['es'],
          fileName: (_format, name) => `${name}.js`,
        },
        rolldownOptions: {
          preserveEntrySignatures: 'strict',
          cwd: folder,
          output: {
            chunkFileNames: '[name]-[hash].js',
            // A terminal has no page to load more files, so its client is one module.
            ...(isTerminal ? { codeSplitting: false } : {}),
          },
        },
      },
    }),
  );
  refuseStyles(output, `The client "${renderer.name}"`);
}

async function runBuild(
  config: InlineConfig,
): Promise<readonly (Rolldown.OutputChunk | Rolldown.OutputAsset)[]> {
  try {
    const result = await build(config);
    const outputs = Array.isArray(result) ? result : [result];
    return outputs.flatMap((item) => ('output' in item ? item.output : []));
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(
      `The build failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** A host gives a client no page of its own, so styles come from its code. */
function refuseStyles(
  output: readonly (Rolldown.OutputChunk | Rolldown.OutputAsset)[],
  what: string,
): void {
  const styles = output.filter(({ fileName }) => fileName.endsWith('.css'));
  if (styles.length > 0) {
    throw new Problem(
      `${what} imports CSS, which a bundle does not hold yet. Add the styles from the code of the client, for example with a <style> element.`,
    );
  }
}

/** Copies the assets of the game and of its plugins, each under its ID. */
function copyAssets(project: Project, out: string, files: SourceFiles): Record<string, string> {
  const assets: Record<string, string> = {};
  for (const [id, file] of Object.entries(sortRecord(listAssets(project)))) {
    const source = path.join(file.plugin?.folder ?? project.folder, file.path);
    // A plugin names its assets `plugin:name`, which becomes the folder `plugin/name`.
    const target = `assets/${id.replace(':', '/')}${path.extname(file.path)}`;
    if (Object.values(assets).includes(target)) {
      throw new Problem(`Two assets would both be ${target} in the bundle. Rename one of them.`);
    }
    copyInto(source, path.join(out, target));
    files.add(source);
    assets[id] = target;
  }
  return assets;
}

function copyInto(source: string, target: string): void {
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(source, target);
}

/** A folder name for a client, from its name: `Pixi` becomes `pixi`. */
function toFolderName(name: string, used: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'client';
  let candidate = base;
  for (let index = 2; used.has(candidate); index += 1) candidate = `${base}-${String(index)}`;
  used.add(candidate);
  return candidate;
}

/** Checks the built rules as the rules of the game folder. */
async function loadRules(project: Project, out: string): Promise<LoadedGame> {
  const rules = await importModule(path.join(out, 'rules.js'));
  return toProblem(() =>
    checkGame({ manifest: { ...project.manifest, rules: 'rules.js' }, rules, bots: null }),
  );
}
