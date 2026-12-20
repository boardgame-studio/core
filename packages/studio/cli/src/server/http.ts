import type { IncomingMessage, ServerResponse } from 'node:http';
import { API_PATH } from '@boardgame-studio/studio-protocol';
import { Problem } from '@boardgame-studio/studio-project';

/** In bytes. A long match with a large state needs a few megabytes. */
const LONGEST_BODY = 64 * 1024 * 1024;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function isApiRequest({ url = '/' }: IncomingMessage): boolean {
  return new URL(url, 'http://localhost').pathname.startsWith(API_PATH);
}

/**
 * Checks who asks, and calls `answer` with the parts of the address after `API_PATH`. An error
 * becomes an `ApiError`.
 */
export async function answerRequest(
  request: IncomingMessage,
  response: ServerResponse,
  answer: (names: readonly string[]) => Promise<void>,
): Promise<void> {
  try {
    checkOrigin(request);
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    await answer(pathname.slice(API_PATH.length).split('/').map(decode));
  } catch (error) {
    const status = error instanceof HttpError ? error.status : error instanceof Problem ? 400 : 500;
    const message = error instanceof Error ? error.message : String(error);
    if (status === 500) console.error(error);
    sendJson(response, status, { message });
  }
}

/**
 * Accepts only the Studio itself and programs on this computer.
 *
 * A browser names the origin of a request, and a website cannot change that. The Studio uses the name
 * `localhost`. The game page uses `127.0.0.1`, so it is refused as well.
 */
function checkOrigin({ headers }: IncomingMessage): void {
  const { host = '', origin } = headers;
  const site = headers['sec-fetch-site'];
  const isLocal = /^localhost:\d+$/.test(host);
  const isOwn = origin === undefined || origin === `http://${host}`;
  const isSameSite = site === undefined || site === 'same-origin' || site === 'none';
  if (!isLocal || !isOwn || !isSameSite) {
    throw new HttpError(403, 'Only the Studio can use this server.');
  }
}

/** Reads the body, and checks that it is JSON. */
export async function readJson(request: IncomingMessage): Promise<string> {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(415, 'Send the data as application/json.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > LONGEST_BODY) throw new HttpError(413, 'The data is too large.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    JSON.parse(text);
  } catch {
    throw new HttpError(400, 'The data is not valid JSON.');
  }
  return text;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    throw new HttpError(400, 'The address is not valid.');
  }
}

export function notFound(): HttpError {
  return new HttpError(404, 'The server does not know this address.');
}

export function sendJson(response: ServerResponse, status: number, content: unknown): void {
  send(response, status, JSON.stringify(content));
}

export function send(response: ServerResponse, status: number, json: string): void {
  response
    .writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    .end(json);
}
