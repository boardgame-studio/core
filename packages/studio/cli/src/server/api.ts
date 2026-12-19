import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  jobRequestSchema,
  type AssetInfo,
  type GuideText,
  type ProjectInfo,
  type ServerEvent,
} from '@boardgame-studio/studio-protocol';
import { listAssets } from '../project/assets.js';
import { getCodeVersion } from '../project/code-version.js';
import type { OpenProject } from '../project/open-project.js';
import { PLATFORM_VERSION } from '../project/platform-version.js';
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
import { SaveStore } from './saves.js';

const IMAGE_TYPES: Readonly<Record<string, string>> = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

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
    if (!isApiRequest(request)) return false;
    await answerRequest(request, response, async ([resource = '', ...names]) => {
      if (names.length > 1) throw notFound();
      await this.#answer(`${request.method ?? ''} ${resource}`, names[0], request, response);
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
      case 'GET guides': {
        const guide = this.#project.manifest.guides[Number(name)];
        if (!/^\d+$/.test(name) || !guide) throw new HttpError(404, `There is no guide ${name}.`);
        const text = await readFile(path.join(this.#project.folder, guide.file), 'utf8');
        sendJson(response, 200, { title: guide.title, text } satisfies GuideText);
        return;
      }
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

  async #getProject(): Promise<ProjectInfo> {
    const code = await getCodeVersion(this.#project.folder);
    // Read after Git answers: the files can change meanwhile.
    const { manifest, problem } = this.#project;
    return {
      manifest,
      platformVersion: PLATFORM_VERSION,
      code,
      problem,
    };
  }

  #getAssets(): Promise<AssetInfo[]> {
    return Promise.all(
      Object.entries(listAssets(this.#project)).map(async ([id, { plugin, path: file }]) => {
        const { size } = await stat(path.join(plugin?.folder ?? this.#project.folder, file));
        return { id, path: plugin ? `${plugin.packageName}/${file}` : file, size };
      }),
    );
  }

  /** Sends the file of an asset, for the images of the guides. Only listed assets can be read. */
  async #sendAsset(id: string, response: ServerResponse): Promise<void> {
    const asset = listAssets(this.#project)[id];
    const type = asset && IMAGE_TYPES[path.extname(asset.path).toLowerCase()];
    if (!asset || type === undefined) throw new HttpError(404, `There is no image "${id}".`);
    const content = await readFile(
      path.join(asset.plugin?.folder ?? this.#project.folder, asset.path),
    );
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
