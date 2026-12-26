import { z } from '@boardgame-studio/sdk';
import { getPlatformAddress, isUploadKey, UPLOAD_KEY } from './keys.js';
import type { PackedBuild } from './pack-build.js';
import { Problem } from './problem.js';
import type { SettingsStore } from './settings.js';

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
      `There is no upload key. Make one at ${getPlatformAddress(settings)}/settings, then run: bgs login --upload-key`,
    );
  }
  if (!isUploadKey(key.value)) {
    const place = key.source === 'environment' ? 'the environment' : '~/.boardgame-studio/.env';
    throw new Problem(`${UPLOAD_KEY} in ${place} is not an upload key.`);
  }
  return { url: getPlatformAddress(settings), key: key.value };
}

/** Sends a report of a simulation. Throws a `Problem`, which never contains the key. */
export function sendReport(
  platform: Platform,
  report: unknown,
  signal?: AbortSignal,
): Promise<UploadResult> {
  return send(platform, 'simulations', report, answerSchema, LONGEST.report, signal);
}

/**
 * Sends a build. The platform does not release it: that takes a person on the site. Throws a
 * `Problem`, which never contains the key.
 */
export function sendBuild(
  platform: Platform,
  { files, analytics }: PackedBuild,
  signal?: AbortSignal,
): Promise<BuildUpload> {
  return send(platform, 'builds', { files, analytics }, buildAnswerSchema, LONGEST.build, signal);
}

async function send<T extends { readonly page: string }>(
  { url, key }: Platform,
  what: 'simulations' | 'builds',
  content: unknown,
  schema: z.ZodType<T>,
  longest: number,
  stop?: AbortSignal,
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
      signal: AbortSignal.any([AbortSignal.timeout(longest), ...(stop ? [stop] : [])]),
    });
    body = await response.json().catch(() => null);
  } catch (error) {
    if (stop?.aborted === true) throw new Problem('The upload was cancelled.');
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
