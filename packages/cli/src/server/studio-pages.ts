import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES_PAGE } from '@boardgame-studio/studio-protocol';

const FOLDER = fileURLToPath(new URL('../../pages/studio', import.meta.url));
const BASE = '/bgs/studio/';

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/** Serves the prebuilt Studio. The page is either for one game, or for the list of all games. Returns `false` when the request is for something else. */
export async function serveStudio(
  request: IncomingMessage,
  response: ServerResponse,
  page: '/' | typeof GAMES_PAGE = '/',
): Promise<boolean> {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const isPage = pathname === page;
  if (!isPage && !pathname.startsWith(BASE)) return false;
  const { host = '' } = request.headers;
  if (isPage && !host.startsWith('localhost:')) {
    // The Studio and the game need different origins, and the other name belongs to the game.
    const port = host.split(':')[1] ?? '';
    response.writeHead(302, { location: `http://localhost:${port}${page}` }).end();
    return true;
  }
  const name = isPage ? 'index.html' : pathname.slice(BASE.length);
  // The build gives its files simple names, so anything else cannot be one of them.
  const content = /^(?:assets\/)?[\w-]+(?:\.[\w-]+)+$/.test(name)
    ? await readFile(path.join(FOLDER, name)).catch(() => null)
    : null;
  if (!content) {
    response.writeHead(404).end();
    return true;
  }
  response
    .writeHead(200, {
      'content-type': TYPES[path.extname(name)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      ...(isPage && { 'content-security-policy': "frame-ancestors 'none'" }),
    })
    .end(content);
  return true;
}
