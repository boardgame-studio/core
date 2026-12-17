import type { IncomingMessage, ServerResponse } from 'node:http';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import {
  API_PATH,
  jobRequestSchema,
  type AssetInfo,
  type ProjectInfo,
  type ServerEvent,
} from '@boardgame-studio/studio-protocol';
import { Problem } from '../problem.js';
import { listAssets } from '../project/assets.js';
import { getCodeVersion } from '../project/code-version.js';
import type { OpenProject } from '../project/open-project.js';
import { PLATFORM_VERSION } from '../project/read-project.js';
import { JobRunner, type JobType } from './jobs.js';
import { SaveStore } from './saves.js';

/** In bytes. A long match with a large state needs a few megabytes. */
const LONGEST_BODY = 64 * 1024 * 1024;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Answers the requests of the Studio. `API_PATH` in the protocol lists them. */
export class StudioApi {
  readonly #project: OpenProject;
  readonly #saves: SaveStore;
  readonly #jobs: JobRunner;
  readonly #streams = new Set<ServerResponse>();
  #announcement: NodeJS.Timeout | null = null;

  constructor(project: OpenProject, jobTypes: Readonly<Record<string, JobType<unknown>>> = {}) {
    this.#project = project;
    this.#saves = new SaveStore(project.folder);
    this.#jobs = new JobRunner(jobTypes, (job) => {
      this.#send({ type: 'job-changed', job });
    });
    project.onChange(() => {
      this.announceChange();
    });
  }

  /** Returns `false` when the request is not for the API. */
  async handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (!pathname.startsWith(API_PATH)) return false;
    try {
      checkOrigin(request);
      const [resource = '', ...names] = pathname.slice(API_PATH.length).split('/').map(decode);
      if (names.length > 1) throw notFound();
      await this.#answer(`${request.method ?? ''} ${resource}`, names[0], request, response);
    } catch (error) {
      const status =
        error instanceof HttpError ? error.status : error instanceof Problem ? 400 : 500;
      const message = error instanceof Error ? error.message : String(error);
      if (status === 500) console.error(error);
      sendJson(response, status, { message });
    }
    return true;
  }

  /** Tells the Studio that files have changed. Many changes at once become one message. */
  announceChange(): void {
    this.#announcement ??= setTimeout(() => {
      this.#announcement = null;
      this.#send({ type: 'project-changed' });
    }, 100);
  }

  close(): void {
    if (this.#announcement) clearTimeout(this.#announcement);
    this.#jobs.cancelAll();
    for (const stream of this.#streams) stream.end();
  }

  async #answer(
    route: string,
    name: string | undefined,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    if (name === undefined) {
      switch (route) {
        case 'GET project':
          sendJson(response, 200, await this.#getProject());
          return;
        case 'GET assets':
          sendJson(response, 200, await this.#getAssets());
          return;
        case 'GET saves':
          sendJson(response, 200, await this.#saves.list());
          return;
        case 'GET jobs':
          sendJson(response, 200, this.#jobs.list());
          return;
        case 'POST jobs': {
          const parsed = jobRequestSchema.safeParse(JSON.parse(await readJson(request)));
          if (!parsed.success) throw new HttpError(400, parsed.error.message);
          sendJson(response, 201, this.#jobs.start(parsed.data));
          return;
        }
        case 'GET events':
          this.#openStream(response);
          return;
      }
      throw notFound();
    }
    switch (route) {
      case 'GET saves': {
        const json = await this.#saves.read(name);
        if (json === null) throw new HttpError(404, `There is no save "${name}".`);
        send(response, 200, json);
        return;
      }
      case 'PUT saves':
        await this.#saves.write(name, await readJson(request));
        response.writeHead(204).end();
        return;
      case 'DELETE saves':
        await this.#saves.delete(name);
        response.writeHead(204).end();
        return;
      case 'DELETE jobs':
        if (!this.#jobs.cancel(name)) throw new HttpError(404, 'There is no such job.');
        response.writeHead(204).end();
        return;
    }
    throw notFound();
  }

  async #getProject(): Promise<ProjectInfo> {
    const { folder, manifest, problem } = this.#project;
    const code = await getCodeVersion(folder);
    return { manifest, platformVersion: PLATFORM_VERSION, code, problem };
  }

  #getAssets(): Promise<AssetInfo[]> {
    return Promise.all(
      Object.entries(listAssets(this.#project)).map(async ([id, file]) => {
        const { size } = await stat(path.join(this.#project.folder, file));
        return { id, path: file, size };
      }),
    );
  }

  #openStream(response: ServerResponse): void {
    response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    // The browser reports an open connection only after the first bytes.
    response.write(': connected\n\n');
    this.#streams.add(response);
    response.on('close', () => {
      this.#streams.delete(response);
    });
  }

  #send(event: ServerEvent): void {
    for (const stream of this.#streams) stream.write(`data: ${JSON.stringify(event)}\n\n`);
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
async function readJson(request: IncomingMessage): Promise<string> {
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

function notFound(): HttpError {
  return new HttpError(404, 'The server does not know this address.');
}

function sendJson(response: ServerResponse, status: number, content: unknown): void {
  send(response, status, JSON.stringify(content));
}

function send(response: ServerResponse, status: number, json: string): void {
  response
    .writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    .end(json);
}
