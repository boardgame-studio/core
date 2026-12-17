import { parseArgs } from 'node:util';
import { startDevServer } from './server/dev-server.js';
import { Problem } from './problem.js';
import { PLATFORM_VERSION, readProject } from './project/read-project.js';

const HELP = `Usage: bgs dev [folder]

Opens a game folder in the Studio. Without a folder, it opens the current one.

Options:
  --port <number>  The port of the local server. The default is 4700
  --no-open        Do not open the browser
  --version        Show the version
  --help           Show this text`;

/** Runs one command. Returns after the server has started. Throws a `Problem` for wrong use. */
export async function run(args: readonly string[]): Promise<void> {
  const { values, positionals } = parse(args);
  if (values.version) {
    console.log(PLATFORM_VERSION);
    return;
  }
  const [command, folder = '.', ...rest] = positionals;
  if (values.help || command === undefined) {
    console.log(HELP);
    return;
  }
  if (command !== 'dev' || rest.length > 0) {
    throw new Problem(`Unknown command: bgs ${positionals.join(' ')}\n\n${HELP}`);
  }

  const project = readProject(folder);
  const server = await startDevServer(project, { port: parsePort(values.port) });
  console.log(`${project.manifest.name} is running at ${server.url}\nPress Ctrl+C to stop.`);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void server.close().finally(() => process.exit(0));
    });
  }
  if (values.open) server.openBrowser();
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
