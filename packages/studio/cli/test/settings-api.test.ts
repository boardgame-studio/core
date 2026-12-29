import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type { AiAnswer, SettingsInfo } from '@boardgame-studio/studio-protocol';
import { Library, SettingsStore } from '@boardgame-studio/studio-project';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { AnthropicClient } from '../src/server/ai.js';
import { startStudioServer } from '../src/server/studio-server.js';
import { createFolder } from '../../project/test/game-folder.js';

const KEY = 'sk-ant-test-123';

async function start(create: (params: Record<string, unknown>) => Promise<unknown>) {
  const home = createFolder();
  const keys: (string | null)[] = [];
  const createClient = (apiKey: string | null) => {
    keys.push(apiKey);
    return { beta: { messages: { create } } } as unknown as AnthropicClient;
  };
  const settings = new SettingsStore(home, {});
  const studio = await startStudioServer(new Library(home), { port: 0, settings, createClient });
  onTestFinished(() => studio.close());
  const request = async (method: string, address: string, body?: unknown, headers = {}) => {
    const response = await fetch(new URL(`/api/${address}`, studio.url), {
      method,
      headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, text, body: (text ? JSON.parse(text) : null) as unknown };
  };
  return { home, keys, request };
}

const answer = (params: Record<string, unknown>) =>
  Promise.resolve({
    content: [{ type: 'text', text: 'Two players.' }],
    model: params.model,
    stop_reason: 'end_turn',
  });

describe('the settings of the local server', () => {
  it('shows the settings, and keeps a change', async () => {
    const { request } = await start(answer);
    const first = await request('GET', 'settings');
    expect(first.body).toEqual({
      settings: { port: 4700, botTimeLimit: 5000, aiModel: 'claude-sonnet-5-6' },
      keys: { platform: 'none', anthropic: 'none' },
      platform: 'https://cardboardgames.dev',
    } satisfies SettingsInfo);
    const changed = await request('PUT', 'settings', { botTimeLimit: 2500 });
    expect((changed.body as SettingsInfo).settings.botTimeLimit).toBe(2500);
    const refused = await request('PUT', 'settings', { botTimeLimit: 5 });
    expect(refused.status).toBe(400);
    expect((refused.body as { message: string }).message).toContain('botTimeLimit');
  });

  it('stores a key that no answer contains', async () => {
    const { home, request } = await start(answer);
    expect((await request('PUT', 'keys/anthropic', { key: KEY })).status).toBe(204);
    const info = await request('GET', 'settings');
    expect((info.body as SettingsInfo).keys.anthropic).toBe('file');
    expect(info.text).not.toContain(KEY);
    expect(statSync(path.join(home, '.env')).mode & 0o777).toBe(0o600);
    expect(readFileSync(path.join(home, '.env'), 'utf8')).toContain(KEY);
    expect((await request('DELETE', 'keys/anthropic')).status).toBe(204);
    expect(((await request('GET', 'settings')).body as SettingsInfo).keys.anthropic).toBe('none');
    expect((await request('PUT', 'keys/platform', { key: KEY })).status).toBe(400);
    const upload = { key: 'bgs_upload_test' };
    expect((await request('PUT', 'keys/platform', upload)).status).toBe(204);
    expect(((await request('GET', 'settings')).body as SettingsInfo).keys.platform).toBe('file');
    expect((await request('PUT', 'keys/openai', { key: KEY })).status).toBe(404);
  });

  it('asks the model with the stored key, and answers with its text', async () => {
    const create = vi.fn(answer);
    const { keys, request } = await start(create);
    await request('PUT', 'keys/anthropic', { key: KEY });
    const asked = await request('POST', 'ai/messages', {
      system: 'You know board games.',
      messages: [{ role: 'user', content: 'How many play Oware?' }],
    });
    expect(asked.body).toEqual({
      text: 'Two players.',
      model: 'claude-sonnet-5-6',
      stopReason: 'end_turn',
    } satisfies AiAnswer);
    expect(keys).toEqual([KEY]);
    expect(create).toHaveBeenCalledWith({
      model: 'claude-sonnet-5-6',
      max_tokens: 16_000,
      system: 'You know board games.',
      messages: [{ role: 'user', content: 'How many play Oware?' }],
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
  });

  it('explains a failure of the provider, and refuses other websites', async () => {
    const { request } = await start(() =>
      Promise.reject(new Anthropic.APIConnectionError({ message: 'offline' })),
    );
    const failed = await request('POST', 'ai/messages', {
      messages: [{ role: 'user', content: 'Hello' }],
    });
    expect(failed.status).toBe(502);
    expect(failed.body).toEqual({ message: 'The local server could not reach Anthropic.' });
    const foreign = await request('GET', 'settings', undefined, {
      origin: 'http://example.com',
      'sec-fetch-site': 'cross-site',
    });
    expect(foreign.status).toBe(403);
  });
});
