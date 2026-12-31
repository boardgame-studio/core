import { Socket } from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  DEFAULT_SETTINGS,
  findGames,
  findPlatform,
  isBundle,
  isGame,
  Library,
  Problem,
  PLATFORM_VERSION,
  readBundle,
  readProject,
  SettingsStore,
} from '@boardgame-studio/studio-project';
import { openBrowser } from './server/open-browser.js';
import { serveGame } from './server/serve-game.js';
import { startStudioServer } from './server/studio-server.js';
import { createGame } from './create/create-game.js';
import { playGame } from './play/play-game.js';
import { buildGame } from './build/build-game.js';
import { changeOf, chooseVersion, findBreak, terminalQuestion } from './build/choose-version.js';
import { SERVE_CHANNEL, writeSimulationProgress } from '@boardgame-studio/studio-protocol';
import { describeProgress, describeReport, simulateGame } from './simulate/simulate-game.js';
import { keepUploadKey } from './upload/login.js';
import { findBuild, uploadBuild } from './upload/upload-build.js';
import { findReport, upload } from './upload/upload.js';

const HELP = `Usage:
  bgs studio           Open the Studio with the list of all your games
  bgs dev [folder]     Open one game in the Studio, and add it to the list. The default is the
                       current folder. The folder can also contain several games, or be a
                       bundle of bgs build
  bgs serve [folder]   Only for the Studio app, which starts it. Run one game without the list of
                       your games, and without a port of its own
  bgs create <folder>  Create a folder with a small game to start from
  bgs build [folder]   Build the bundle of a game: its rules, bots, clients and assets, with the
                       hash of every file. Then play a match with it. It asks for the version of
                       the build. The default is the current folder
  bgs play [folder]    Play a game in the terminal against the computer, with its client of kind
                       "terminal". The default is the current folder
  bgs simulate [folder]
                       Build a game, let its bots play many matches, and write a report. The
                       default is the current folder
  bgs upload [report]  Send a report of bgs simulate to the Simulation Lab of the platform. Give the
                       name of a report in the current folder, or a .json file. The default is
                       the newest. With --build, send the build of that version instead
  bgs login --upload-key
                       Keep the key for uploads on this computer. It asks for the key

Options for studio, dev and serve:
  --port <number>  The port of the local server. The default comes from the settings of the
                   Studio, or is 4700. For serve, it is the one of the app
  --no-open        Do not open the browser

Options for create:
  --name <text>    The name of the game. The default comes from the name of the folder
  --git            Also start a git repository
  --client <name>  Also add a client, such as pixi. For a folder that is already a game, only add
                   the client

Options for build:
  --out <folder>   Where the bundle goes. The default is .bgs/<version>/build
  --patch, --minor, --major, --keep
                   What the build changes, instead of the question: a repair, something new, a game
                   that plays differently, or nothing. The new version goes to game.json. Without a
                   terminal, the version stays
  --upload         Send the build to the platform, without the source. Only you see it until you
                   release it

Options for play:
  --client <name>  The client to play with. The default is the first one for the terminal
  --seed <text>    Play the match of this seed again. The default is a new match

Options for simulate:
  --build <version>  Play the build of this version, such as 0.3.0, instead of the files as they are
  --matches <number>  How many matches. The default is 1000
  --bots <list>    The bots by their IDs, with commas: one for each seat, or one for all seats. The
                   default is the first bot of the game. "Random" plays random moves
  --players <number>  How many players, when one bot plays all seats. The default is the fewest
  --seed <text>    The same seed gives the same matches. The default is a new one
  --options <json> The options of the game, such as '{"target":50}'
  --no-rotate      Keep every bot in its seat. Otherwise they move one seat on after each match
  --name <text>    The name of the report. The default is the time
  --again <name>   Run the experiment of this report again, and say whether it went the same
  --workers <number>  How many matches at the same time. The default is one for each processor core
  --timeout <seconds>  Stop a match after this time. The default is 300
  --page           Also write the report as an HTML page, to open it in a browser
  --progress       Write how far each thread is as lines of JSON, for a program that reads them
  --upload         Send the report to the Simulation Lab of the platform when the run ends
  It ends with the code 1 when a match failed

Options for upload:
  --build <version>  Send the build of this version, such as 0.3.0, as bgs build made it

Other options:
  --version        Show the version
  --help           Show this text`;

/**
 * Runs one command. Returns after the server has started, or after a match in the terminal. Throws a
 * `Problem` for wrong use.
 */
export async function run(args: readonly string[]): Promise<void> {
  const { values, positionals } = parse(args);
  if (values.version) {
    console.log(PLATFORM_VERSION);
    return;
  }
  const [command, folder, ...rest] = positionals;
  if (values.help || command === undefined) {
    console.log(HELP);
    return;
  }
  const options = {
    port: values.port === undefined ? null : parsePort(values.port),
    opens: values.open,
  };
  if (command === 'studio' && folder === undefined) {
    await open(null, options);
  } else if (command === 'dev' && rest.length === 0) {
    await open(folder ?? '.', options);
  } else if (command === 'serve' && rest.length === 0) {
    if (options.port === null) throw new Problem('Give the port of the Studio app with --port.');
    await serveGame(readGame(folder ?? '.'), {
      port: options.port,
      channel: openChannel(),
      settings: new SettingsStore(),
      input: process.stdin,
      print: (line) => {
        console.log(line);
      },
    });
  } else if (command === 'play' && rest.length === 0) {
    await playGame(folder ?? '.', { client: values.client, seed: values.seed });
  } else if (command === 'build' && rest.length === 0) {
    await build(folder ?? '.', values);
  } else if (command === 'simulate' && rest.length === 0) {
    await simulate(folder ?? '.', values);
  } else if (command === 'upload' && rest.length === 0) {
    const platform = findPlatform(new SettingsStore());
    if (values.build !== undefined) {
      if (folder !== undefined) throw new Problem('--build goes without the name of a report.');
      console.log(await uploadBuild(platform, findBuild('.', values.build), '.'));
      return;
    }
    const { name, report } = await findReport('.', folder);
    console.log(`Sending the report "${name}" of ${report.game.name}.`);
    console.log(await upload(platform, report));
  } else if (command === 'login' && folder === undefined && values['upload-key']) {
    console.log(await keepUploadKey(new SettingsStore()));
  } else if (command === 'create' && folder !== undefined && rest.length === 0) {
    console.log(createGame(folder, { name: values.name, git: values.git, client: values.client }));
  } else {
    throw new Problem(`Unknown command: bgs ${positionals.join(' ')}\n\n${HELP}`);
  }
}

/** The pipe that the Studio app gives to `bgs serve`. */
function openChannel(): Socket {
  try {
    return new Socket({ fd: SERVE_CHANNEL, readable: true, writable: true });
  } catch {
    throw new Problem('bgs serve is only for the Studio app. Run: bgs dev');
  }
}

/** Runs `bgs build`. A build that fails leaves the version as it was. */
async function build(folder: string, values: ReturnType<typeof parse>['values']): Promise<void> {
  const change = changeOf(values);
  // Checked first: a missing key must not show up after the build.
  const platform = values.upload ? findPlatform(new SettingsStore()) : null;
  let undo = (): void => undefined;
  let built;
  try {
    built = await buildGame(folder, {
      out: values.out,
      log: (line) => {
        console.log(line);
      },
      chooseVersion: async (facts, before) => {
        const broken = findBreak(facts, before);
        const chosen = await chooseVersion(folder, change, terminalQuestion(), broken);
        undo = chosen.undo;
        if (chosen.text !== null) console.log(chosen.text);
        return chosen.version;
      },
    });
  } catch (error) {
    undo();
    throw error;
  }
  console.log(`Built ${built.manifest.name} as ${built.name} in ${built.folder}`);
  if (platform === null) return;
  console.log(`Uploading it to ${platform.url}…`);
  try {
    console.log(await uploadBuild(platform, built, folder));
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    throw new Problem(
      `The build was not uploaded. ${error.message}\nIt is still on your computer.`,
    );
  }
}

/** Runs `bgs simulate`. Ctrl+C stops it and keeps the matches that are over. */
async function simulate(folder: string, values: ReturnType<typeof parse>['values']): Promise<void> {
  if (values.again !== undefined) {
    const extra = (['matches', 'bots', 'players', 'seed', 'options'] as const).find(
      (name) => values[name] !== undefined,
    );
    if (extra !== undefined || !values.rotate) {
      throw new Problem(
        `--again takes the experiment from the report, so it does not go with --${extra ?? 'no-rotate'}.`,
      );
    }
  }
  // Checked first: a missing key must not show up after a long run.
  const platform = values.upload ? findPlatform(new SettingsStore()) : null;
  const stop = new AbortController();
  const cancel = () => {
    stop.abort();
  };
  process.once('SIGINT', cancel);
  const live = process.stdout.isTTY;
  const clear = () => {
    if (live) process.stdout.write('\r\u001b[K');
  };
  let result;
  try {
    result = await simulateGame(folder, {
      build: values.build,
      matches: parseCount('matches', values.matches),
      bots: values.bots?.split(',').map((id) => id.trim()),
      players: parseCount('players', values.players),
      seed: values.seed,
      options: parseJson(values.options),
      rotate: values.rotate,
      name: values.name,
      again: values.again,
      workers: parseCount('workers', values.workers),
      timeout: parseCount('timeout', values.timeout),
      page: values.page,
      signal: stop.signal,
      log: (line) => {
        clear();
        console.log(line);
      },
      // A log file does not need a line for each step.
      progress: (now) => {
        if (values.progress) console.log(writeSimulationProgress(now));
        else if (live) process.stdout.write(`\r\u001b[K${describeProgress(now)}`);
      },
    });
  } finally {
    clear();
    process.off('SIGINT', cancel);
  }
  const { report, name, files } = result;
  console.log(`\n${describeReport(report)}\n\nReport: ${files.data}`);
  if (files.page !== null) console.log(`Page:   ${files.page}`);
  if (report.summary.endings.failed > 0) process.exitCode = 1;
  if (platform === null) return;
  if (report.matches.length === 0) {
    console.log('Nothing was uploaded, because no match is over.');
    return;
  }
  try {
    console.log(await upload(platform, report));
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const again = path.resolve(folder) === process.cwd() ? name : files.data;
    throw new Problem(
      `The report was not uploaded. ${error.message}\nIt is still on your computer. To send it later: bgs upload "${again}"`,
    );
  }
}

function parseCount(name: string, text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < 1 || !Number.isSafeInteger(value)) {
    throw new Problem(`--${name} needs a whole number from 1, but got "${text}".`);
  }
  return value;
}

function parseJson(text: string | undefined): unknown {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new Problem(`--options needs JSON, such as '{"target":50}', but got: ${text}`);
  }
}

/** Opens one game, or the list of all games when `folder` is `null` or contains several games. */
async function open(
  folder: string | null,
  { port: givenPort, opens }: { readonly port: number | null; readonly opens: boolean },
): Promise<void> {
  const library = new Library();
  const settings = new SettingsStore();
  const port = givenPort ?? readPort(settings);
  const hasList = folder === null || (!isGame(folder) && findGames(folder).length > 0);
  // Checked first, because without this game there is nothing to start.
  const game = hasList ? null : readGame(folder);
  if (folder !== null) remember(library, folder);
  const studio = await startStudioServer(library, { port, settings });
  const url = game ? await studio.openGame(game.folder) : studio.url;
  const title = game ? `${game.name} is running` : 'The Studio is running';
  console.log(`${title} at ${url}\nPress Ctrl+C to stop.`);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void studio.close().finally(() => process.exit(0));
    });
  }
  if (opens) openBrowser(url);
}

/** Reads a game folder or a bundle. Throws a `Problem`. */
function readGame(folder: string): { readonly folder: string; readonly name: string } {
  if (isBundle(folder)) {
    const bundle = readBundle(folder);
    return { folder: bundle.folder, name: `${bundle.manifest.name} (${bundle.name})` };
  }
  const { folder: place, manifest } = readProject(folder);
  return { folder: place, name: manifest.name };
}

/** The list is an extra, so a problem with its file does not stop the developer. */
function remember(library: Library, folder: string): void {
  try {
    library.add(path.resolve(folder));
  } catch (error) {
    console.warn(error instanceof Error ? error.message : String(error));
  }
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      allowNegative: true,
      options: {
        port: { type: 'string' },
        open: { type: 'boolean', default: true },
        name: { type: 'string' },
        git: { type: 'boolean', default: false },
        client: { type: 'string' },
        seed: { type: 'string' },
        out: { type: 'string' },
        matches: { type: 'string' },
        bots: { type: 'string' },
        players: { type: 'string' },
        options: { type: 'string' },
        rotate: { type: 'boolean', default: true },
        again: { type: 'string' },
        workers: { type: 'string' },
        timeout: { type: 'string' },
        patch: { type: 'boolean', default: false },
        minor: { type: 'boolean', default: false },
        major: { type: 'boolean', default: false },
        keep: { type: 'boolean', default: false },
        upload: { type: 'boolean', default: false },
        page: { type: 'boolean', default: false },
        progress: { type: 'boolean', default: false },
        build: { type: 'string' },
        'upload-key': { type: 'boolean', default: false },
        version: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    throw new Problem(`${error instanceof Error ? error.message : String(error)}\n\n${HELP}`);
  }
}

/** The settings are an extra, so a problem with their file does not stop the developer. */
function readPort(settings: SettingsStore): number {
  try {
    return settings.read().port;
  } catch (error) {
    console.warn(error instanceof Error ? error.message : String(error));
    return DEFAULT_SETTINGS.port;
  }
}

function parsePort(text: string): number {
  const port = Number(text);
  if (!/^\d+$/.test(text) || port < 1 || port > 65535) {
    throw new Problem(`"${text}" is not a port. Use a number from 1 to 65535.`);
  }
  return port;
}
