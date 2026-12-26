import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES_PAGE, readGamePage, SETTINGS_PAGE } from '@boardgame-studio/studio-protocol';

const FOLDER = fileURLToPath(new URL('../../pages/studio', import.meta.url));
const BASE = '/bgs/studio/';

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/**
 * Serves the prebuilt Studio: the list of all games, the page of each game, and their files. Returns
 * `false` when the request is for something else.
 */
export async function serveStudio(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<boolean> {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const isPage =
    pathname === GAMES_PAGE || pathname === SETTINGS_PAGE || readGamePage(pathname) !== null;
  if (!isPage && !pathname.startsWith(BASE)) return false;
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
