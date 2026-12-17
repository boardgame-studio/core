import { parseArgs } from 'node:util';
import { startDevServer } from './server/dev-server.js';
import { createGame } from './create/create-game.js';
import { Problem } from './problem.js';
import { PLATFORM_VERSION, readProject } from './project/read-project.js';

const HELP = `Usage:
  bgs dev [folder]     Open a game folder in the Studio. The default is the current folder
  bgs create <folder>  Create a folder with a small game to start from

Options for dev:
  --port <number>  The port of the local server. The default is 4700
  --no-open        Do not open the browser

Options for create:
  --name <text>    The name of the game. The default comes from the name of the folder
  --git            Also start a git repository

Other options:
  --version        Show the version
  --help           Show this text`;

/** Runs one command. Returns after the server has started. Throws a `Problem` for wrong use. */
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
  if (command === 'dev' && rest.length === 0) {
    await dev(folder ?? '.', { port: parsePort(values.port), opens: values.open });
  } else if (command === 'create' && folder !== undefined && rest.length === 0) {
    console.log(createGame(folder, { name: values.name, git: values.git }));
  } else {
    throw new Problem(`Unknown command: bgs ${positionals.join(' ')}\n\n${HELP}`);
  }
}

async function dev(
  folder: string,
  { port, opens }: { readonly port: number; readonly opens: boolean },
): Promise<void> {
  const project = readProject(folder);
  const server = await startDevServer(project, { port });
  console.log(`${project.manifest.name} is running at ${server.url}\nPress Ctrl+C to stop.`);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void server.close().finally(() => process.exit(0));
    });
  }
  if (opens) server.openBrowser();
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      allowPositionals: true,
      allowNegative: true,
      options: {
        port: { type: 'string', default: '4700' },
        open: { type: 'boolean', default: true },
        name: { type: 'string' },
        git: { type: 'boolean', default: false },
        version: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    throw new Problem(`${error instanceof Error ? error.message : String(error)}\n\n${HELP}`);
  }
}

function parsePort(text: string): number {
  const port = Number(text);
  if (!/^\d+$/.test(text) || port < 1 || port > 65535) {
    throw new Problem(`"${text}" is not a port. Use a number from 1 to 65535.`);
  }
  return port;
}
