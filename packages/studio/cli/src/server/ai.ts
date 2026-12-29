import Anthropic from '@anthropic-ai/sdk';
import type { AiAnswer, AiRequest } from '@boardgame-studio/studio-protocol';
import { ANTHROPIC_KEY, type SettingsStore } from '@boardgame-studio/studio-project';
import { HttpError } from './http.js';

/** The part of the client of Anthropic that the AI resource uses. */
export type AnthropicClient = Pick<Anthropic, 'beta'>;

/**
 * Makes a client with the stored key. Without one, the client of Anthropic finds a key in the
 * environment, or a sign-in of `ant auth login`.
 */
export type CreateClient = (apiKey: string | null) => AnthropicClient;

const createAnthropic: CreateClient = (apiKey) =>
  apiKey === null ? new Anthropic() : new Anthropic({ apiKey });

/**
 * These models can hand a request that they decline to another model on the server of Anthropic,
 * instead of ending with a refusal.
 */
const HAS_FALLBACKS = new Set([
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-6',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-6',
  'claude-sonnet-5-5',
]);

/**
 * Answers `POST ai/messages`. Only the local server calls the provider, so the key never leaves this
 * process.
 */
export async function askModel(
  settings: SettingsStore,
  request: AiRequest,
  createClient: CreateClient = createAnthropic,
): Promise<AiAnswer> {
  const { aiModel: model } = settings.read();
  let client: AnthropicClient;
  try {
    client = createClient(settings.getKey(ANTHROPIC_KEY)?.value ?? null);
  } catch {
    throw noKey();
  }
  try {
    const response = await client.beta.messages.create({
      model,
      max_tokens: request.maxTokens ?? 16_000,
      ...(request.system !== undefined && { system: request.system }),
      messages: request.messages,
      ...(HAS_FALLBACKS.has(model) && {
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      }),
    });
    const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : []));
    return { text: text.join(''), model: response.model, stopReason: response.stop_reason };
  } catch (error) {
    throw explain(error);
  }
}

function noKey(): HttpError {
  return new HttpError(
    400,
    'There is no key for Anthropic. Set one in the settings of the Studio, set ANTHROPIC_API_KEY, or sign in with `ant auth login`.',
  );
}

/** Turns an error of the client into a message for the developer, without the key. */
function explain(error: unknown): HttpError {
  if (error instanceof Anthropic.AuthenticationError) {
    return new HttpError(400, 'Anthropic refused the key. Check it in the settings of the Studio.');
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new HttpError(400, `The key may not use this model: ${error.message}`);
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new HttpError(400, `Anthropic does not know this model: ${error.message}`);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new HttpError(429, 'Anthropic asks to wait before the next request.');
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new HttpError(400, `Anthropic refused the request: ${error.message}`);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new HttpError(502, 'The local server could not reach Anthropic.');
  }
  if (error instanceof Anthropic.APIError) {
    return new HttpError(502, `Anthropic answered with an error: ${error.message}`);
  }
  if (error instanceof Anthropic.AnthropicError) return noKey();
  return error instanceof HttpError ? error : new HttpError(500, String(error));
}
