import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  jobRequestSchema,
  renameSchema,
  type AssetInfo,
  type GuideText,
  type ProjectInfo,
  type ServerEvent,
} from '@boardgame-studio/studio-protocol';
import { PLATFORM_VERSION } from '@boardgame-studio/studio-project';
import type { GameSource } from './game-source.js';
import {
  answerRequest,
  HttpError,
  isApiRequest,
  notFound,
  readJson,
  send,
  sendJson,
} from './http.js';
import { JobRunner, type JobType } from './jobs.js';
import { listMatches } from './matches.js';
import { SaveStore } from './saves.js';
import { listSimulations, readAnalyticsFile, readSimulation } from './simulations.js';
import { describeBuild } from '../simulate/describe-build.js';
import { measureMatch } from '../simulate/measure-match.js';
import { playAgain } from '../simulate/play-again.js';
import { ReportStore } from '../simulate/reports.js';

const IMAGE_TYPES: Readonly<Record<string, string>> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

/** Answers the requests of the Studio. `API_PATH` in the protocol lists them. */
export class StudioApi {
  readonly #project: GameSource;
  readonly #saves: SaveStore;
  readonly #playtests: SaveStore;
  readonly #simulations: ReportStore;
  readonly #jobs: JobRunner;
  readonly #streams = new Set<ServerResponse>();
  #announcement: NodeJS.Timeout | null = null;

  constructor(project: GameSource, jobTypes: Readonly<Record<string, JobType<unknown>>> = {}) {
    this.#project = project;
    this.#saves = new SaveStore(project.folder, 'saves');
    this.#playtests = new SaveStore(project.folder, 'playtests');
    this.#simulations = new ReportStore(project.folder);
    this.#jobs = new JobRunner(jobTypes, (job) => {
      this.#send({ type: 'job-changed', job });
    });
    project.onChange(() => {
      this.announceChange();
    });
  }

  /** Returns `false` when the request is not for the API. */
  async handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    if (!isApiRequest(request)) return false;
    await answerRequest(request, response, async ([resource = '', ...names]) => {
      const [name, file, ...rest] = names;
      const store = { saves: this.#saves, playtests: this.#playtests }[resource];
      const [part, index = '', ...more] = rest;
      if (resource === 'simulations' && name !== undefined && file !== undefined) {
        const isMatch = part === 'matches' && /^\d{1,6}$/.test(index) && more.length === 0;
        if (isMatch && request.method === 'GET') {
          const place = { version: name, name: file, index: Number(index) };
          sendJson(response, 200, await playAgain(this.#simulations, this.#project.folder, place));
          return;
        }
      }
      if (store && name !== undefined && file !== undefined && rest.join('/') === 'numbers') {
        if (request.method !== 'GET') throw notFound();
        const place = { version: name, name: file };
        sendJson(response, 200, await measureMatch(store, this.#project.folder, place));
        return;
      }
      if (rest.length > 0) throw notFound();
      if (name !== undefined && file !== undefined) {
        if (resource === 'simulations') {
          await this.#answerSimulation(name, file, request, response);
          return;
        }
        if (!store) throw notFound();
        await this.#answerFile(store, name, file, request, response);
      } else await this.#answer(`${request.method ?? ''} ${resource}`, name, request, response);
    });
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
        case 'GET analytics':
          sendJson(response, 200, await readAnalyticsFile(this.#project.folder));
          return;
        case 'GET builds':
          sendJson(response, 200, this.#project.listBuilds());
          return;
        case 'GET saves':
          sendJson(response, 200, await listMatches(this.#saves));
          return;
        case 'GET playtests':
          sendJson(response, 200, await listMatches(this.#playtests));
          return;
        case 'GET simulations':
          sendJson(response, 200, await listSimulations(this.#simulations));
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
      case 'GET guides': {
        const guide = this.#project.manifest.guides[Number(name)];
        if (!/^\d+$/.test(name) || !guide) throw new HttpError(404, `There is no guide ${name}.`);
        const text = await readFile(path.join(this.#project.folder, guide.file), 'utf8');
        sendJson(response, 200, { title: guide.title, text } satisfies GuideText);
        return;
      }
      case 'GET builds':
        sendJson(response, 200, await describeBuild(this.#project.folder, name));
        return;
      case 'GET assets':
        await this.#sendAsset(name, response);
        return;
      case 'DELETE jobs':
        if (!this.#jobs.cancel(name)) throw new HttpError(404, 'There is no such job.');
        response.writeHead(204).end();
        return;
    }
    throw notFound();
  }

  async #answerFile(
    store: SaveStore,
    version: string,
    name: string,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    switch (request.method) {
      case 'GET': {
        const json = await store.read(version, name);
        if (json === null) throw new HttpError(404, `There is no match "${name}".`);
        send(response, 200, json);
        return;
      }
      case 'PUT':
        await store.write(version, name, await readJson(request));
        response.writeHead(204).end();
        return;
      case 'DELETE':
        await store.delete(version, name);
        response.writeHead(204).end();
        return;
    }
    throw notFound();
  }

  async #answerSimulation(
    version: string,
    name: string,
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    switch (request.method) {
      case 'GET': {
        const result = await readSimulation(this.#simulations, this.#project.folder, version, name);
        if (result === null) throw new HttpError(404, `There is no result "${name}".`);
        sendJson(response, 200, result);
        return;
      }
      case 'PATCH': {
        const parsed = renameSchema.safeParse(JSON.parse(await readJson(request)));
        if (!parsed.success) throw new HttpError(400, parsed.error.message);
        await this.#simulations.writeTitle(version, name, parsed.data.title);
        response.writeHead(204).end();
        return;
      }
      case 'DELETE':
        await this.#simulations.delete(version, name);
        response.writeHead(204).end();
        return;
    }
    throw notFound();
  }

  async #getProject(): Promise<ProjectInfo> {
    const code = await this.#project.readCodeVersion();
    // Read after Git answers: the files can change meanwhile.
    const { manifest, problem, bundle } = this.#project;
    return {
      manifest,
      platformVersion: PLATFORM_VERSION,
      code,
      bundle,
      problem,
    };
  }

  #getAssets(): Promise<AssetInfo[]> {
    return Promise.all(
      Object.entries(this.#project.listAssets()).map(async ([id, { file, shown }]) => {
        const { size } = await stat(file);
        return { id, path: shown, size };
      }),
    );
  }

  /** Sends the file of an asset, for the images of the guides. Only listed assets can be read. */
  async #sendAsset(id: string, response: ServerResponse): Promise<void> {
    const asset = this.#project.listAssets()[id];
    const type = asset && IMAGE_TYPES[path.extname(asset.file).toLowerCase()];
    if (!asset || type === undefined) throw new HttpError(404, `There is no image "${id}".`);
    const content = await readFile(asset.file);
    response
      .writeHead(200, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        // An SVG file can contain scripts. They must not run.
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      })
      .end(content);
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
