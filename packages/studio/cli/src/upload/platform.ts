import type { SimulationReport } from '@boardgame-studio/runtime-batch';
import { z } from '@boardgame-studio/sdk';
import { Problem, type SettingsStore } from '@boardgame-studio/studio-project';

/** The variable with the secret key that may add results and builds to the games of its owner. */
export const UPLOAD_KEY = 'BGS_UPLOAD_KEY';
/** The variable with the address of another platform, such as one for tests. */
export const PLATFORM_URL = 'BGS_PLATFORM_URL';

const DEFAULT_PLATFORM = 'https://cardboardgames.dev';
/** In milliseconds. A report has a few megabytes at most, and a build has all of its images. */
const LONGEST = { report: 60_000, build: 300_000 };

/** Where uploads go, and the key for it. */
export interface Platform {
  readonly url: string;
  readonly key: string;
}

const answerSchema = z.object({
  /** Where to read the result, from the root of the platform. */
  page: z.string().startsWith('/'),
  /** The number of the build, or `null` when the platform does not have it. */
  release: z.number().nullable(),
  /** False when the platform has this result already. */
  created: z.boolean(),
});
const buildAnswerSchema = answerSchema
  .pick({ page: true, created: true })
  .extend({ build: z.object({ version: z.string() }) });
export type BuildUpload = z.infer<typeof buildAnswerSchema>;

const refusalSchema = z.object({ error: z.string() });

export interface UploadResult {
  readonly page: string;
  readonly release: number | null;
  readonly created: boolean;
}

/**
 * Reads the key and the address from the environment or `~/.boardgame-studio/.env`. Throws a
 * `Problem`, which never contains the key.
 */
export function findPlatform(settings: SettingsStore): Platform {
  const key = settings.getKey(UPLOAD_KEY);
  if (key === null) {
    throw new Problem(
      `There is no upload key. Make one at ${addressOf(settings)}/settings, then run: bgs login --upload-key`,
    );
  }
  if (!isUploadKey(key.value)) {
    const place = key.source === 'environment' ? 'the environment' : '~/.boardgame-studio/.env';
    throw new Problem(`${UPLOAD_KEY} in ${place} is not an upload key.`);
  }
  return { url: addressOf(settings), key: key.value };
}

export function isUploadKey(text: string): boolean {
  return /^bgs_upload_\w+$/.test(text);
}

/** The address of the platform, without a slash at the end. */
export function addressOf(settings: SettingsStore): string {
  const text = settings.getKey(PLATFORM_URL)?.value ?? DEFAULT_PLATFORM;
  const url = URL.parse(text);
  const isLocal = url?.hostname === 'localhost' || url?.hostname === '127.0.0.1';
  // Over plain HTTP, others on the network could read the key.
  if (!url || !(url.protocol === 'https:' || (url.protocol === 'http:' && isLocal))) {
    throw new Problem(`${PLATFORM_URL} needs an address with https://, but got "${text}".`);
  }
  return url.origin;
}

/** Sends a report to the platform. Throws a `Problem`, which never contains the key. */
export function uploadReport(platform: Platform, report: SimulationReport): Promise<UploadResult> {
  return send(platform, 'simulations', report, answerSchema, LONGEST.report);
}

/**
 * Sends a build: the files of its bundle and of its source, each in base64 by its path. Throws a
 * `Problem`, which never contains the key.
 */
export function sendBuild(
  platform: Platform,
  build: Readonly<Record<'files' | 'source', Readonly<Record<string, string>>>>,
): Promise<BuildUpload> {
  return send(platform, 'builds', build, buildAnswerSchema, LONGEST.build);
}

async function send<T extends { readonly page: string }>(
  { url, key }: Platform,
  what: 'simulations' | 'builds',
  content: unknown,
  schema: z.ZodType<T>,
  longest: number,
): Promise<T> {
  let response;
  let body: unknown;
  try {
    response = await fetch(`${url}/api/uploads/${what}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(content),
      // The key goes to this address and no other.
      redirect: 'manual',
      signal: AbortSignal.timeout(longest),
    });
    body = await response.json().catch(() => null);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    throw new Problem(`${url} ${timedOut ? 'took too long to answer' : 'cannot be reached'}.`);
  }
  const answer = schema.safeParse(body);
  if (response.ok && answer.success) {
    return { ...answer.data, page: `${url}${answer.data.page}` };
  }
  const refusal = refusalSchema.safeParse(body);
  throw new Problem(
    refusal.success
      ? `${url} says: ${refusal.data.error}`
      : `${url} gave an answer that is not from the platform (${String(response.status)}).`,
  );
}
