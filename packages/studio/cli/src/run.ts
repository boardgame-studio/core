import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  DEFAULT_SETTINGS,
  findGames,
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
import { startStudioServer } from './server/studio-server.js';
import { createGame } from './create/create-game.js';
import { playGame } from './play/play-game.js';
import { buildGame } from './build/build-game.js';

const HELP = `Usage:
  bgs studio           Open the Studio with the list of all your games
  bgs dev [folder]     Open one game in the Studio, and add it to the list. The default is the
                       current folder. The folder can also contain several games, or be a
                       bundle of bgs build
  bgs create <folder>  Create a folder with a small game to start from
  bgs build [folder]   Build the bundle of a game: its rules, agents, clients and assets, with the
                       hash of every file. Then play a match with it. The default is the current
                       folder
  bgs play [folder]    Play a game in the terminal against the computer, with its client of kind
                       "terminal". The default is the current folder

Options for studio and dev:
  --port <number>  The port of the local server. The default comes from the settings of the
                   Studio, or is 4700
  --no-open        Do not open the browser

Options for create:
  --name <text>    The name of the game. The default comes from the name of the folder
  --git            Also start a git repository
  --client <name>  Also add a client, such as pixi. For a folder that is already a game, only add
                   the client

Options for build:
  --out <folder>   Where the bundle goes. The default is .bgs/bundle in the game folder

Options for play:
  --client <name>  The client to play with. The default is the first one for the terminal
  --seed <text>    Play the match of this seed again. The default is a new match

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
  } else if (command === 'play' && rest.length === 0) {
    await playGame(folder ?? '.', { client: values.client, seed: values.seed });
  } else if (command === 'build' && rest.length === 0) {
    const built = await buildGame(folder ?? '.', {
      out: values.out,
      log: (line) => {
        console.log(line);
      },
    });
    console.log(`Built ${built.manifest.name} as ${built.name} in ${built.folder}`);
  } else if (command === 'create' && folder !== undefined && rest.length === 0) {
    console.log(createGame(folder, { name: values.name, git: values.git, client: values.client }));
  } else {
    throw new Problem(`Unknown command: bgs ${positionals.join(' ')}\n\n${HELP}`);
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
