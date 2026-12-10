import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  api,
  ApiError,
  isCancelledRequest,
  request,
  setSessionExpiredHandler,
} from '../src/api/http-client';
import { tokenStore } from '../src/api/token-store';

const TOKENS = {
  accessToken: 'fresh',
  refreshToken: 'r2',
  tokenType: 'Bearer',
  expiresIn: 900,
} as const;

type Reply = readonly [number, unknown?];
type Handler = (config: InternalAxiosRequestConfig) => Reply;

const seen: InternalAxiosRequestConfig[] = [];

function respond(config: InternalAxiosRequestConfig, [status, data]: Reply): AxiosResponse {
  const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse;

  if (status >= 400) {
    throw new AxiosError(`status ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
  }

  return response;
}

function useServer(handler: Handler, delayMs = 0): void {
  const adapter: AxiosAdapter = async (config) => {
    seen.push(config);
    await new Promise((resolve) => setTimeout(resolve, delayMs));

    return respond(config, handler(config));
  };

  api.defaults.adapter = adapter;
}

function queue(...replies: Reply[]): Handler {
  return () => replies.shift() ?? [500];
}

const authHeader = (index: number): unknown => seen[index]?.headers.get('Authorization');
const unauthorized: Reply = [401, { error: { code: 'UNAUTHENTICATED', message: 'expired' } }];

describe('request', () => {
  beforeEach(() => {
    seen.length = 0;
    tokenStore.save({ ...TOKENS, accessToken: 'stale', refreshToken: 'r1' });
  });

  afterEach(() => tokenStore.clear());

  it('refreshes the token once on 401 and retries the request', async () => {
    useServer(queue(unauthorized, [201, TOKENS], [200, { ok: true }]));

    await expect(request('/api/v1/videos')).resolves.toEqual({ ok: true });
    expect(authHeader(0)).toBe('Bearer stale');
    expect(seen[1]?.url).toBe('/api/v1/tokens');
    expect(authHeader(1)).toBeUndefined();
    expect(authHeader(2)).toBe('Bearer fresh');
    expect(tokenStore.refreshToken()).toBe('r2');
  });

  it('ends the session when the refresh fails', async () => {
    const expired = vi.fn();

    setSessionExpiredHandler(expired);
    useServer(queue(unauthorized, unauthorized));

    await expect(request('/api/v1/videos')).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledOnce();
    expect(tokenStore.refreshToken()).toBeNull();
  });

  it('keeps the session when the refresh fails on the server side', async () => {
    const expired = vi.fn();

    setSessionExpiredHandler(expired);
    useServer(queue(unauthorized, [500, { error: { code: 'INTERNAL', message: 'db timeout' } }]));

    await expect(request('/api/v1/videos')).rejects.toMatchObject({
      status: 503,
      code: 'SESSION_UNAVAILABLE',
    });
    expect(expired).not.toHaveBeenCalled();
    expect(tokenStore.refreshToken()).toBe('r1');
  });

  it('turns error bodies into ApiError with the server message', async () => {
    useServer(queue([409, { error: { code: 'CONFLICT', message: 'Video is processing' } }]));

    await expect(request('/api/v1/videos/1', { method: 'DELETE' })).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Video is processing',
    });
  });

  it('returns undefined for 204 responses', async () => {
    useServer(queue([204]));

    await expect(request('/api/v1/videos/1/views', { method: 'POST' })).resolves.toBeUndefined();
  });
});

describe('request cancellation', () => {
  beforeEach(() => {
    seen.length = 0;
    tokenStore.save(TOKENS);
    useServer((config) => [200, { url: config.url }], 20);
  });

  afterEach(() => tokenStore.clear());

  it('aborts the previous GET of the same resource when a new one starts', async () => {
    const first = request('/api/v1/videos?q=ca');
    const second = request('/api/v1/videos?q=cat');

    await expect(first).rejects.toSatisfy(isCancelledRequest);
    await expect(second).resolves.toEqual({ url: '/api/v1/videos?q=cat' });
  });

  it('keeps requests for different resources running', async () => {
    const results = await Promise.all([request('/api/v1/videos/a'), request('/api/v1/videos/b')]);

    expect(results).toEqual([{ url: '/api/v1/videos/a' }, { url: '/api/v1/videos/b' }]);
  });

  it('never aborts writes unless asked', async () => {
    const results = await Promise.all([
      request('/api/v1/videos/a/views', { method: 'POST' }),
      request('/api/v1/videos/a/views', { method: 'POST' }),
    ]);

    expect(results).toHaveLength(2);
  });

  it('honours an external abort signal', async () => {
    const controller = new AbortController();
    const pending = request('/api/v1/videos/a', { signal: controller.signal });

    controller.abort();

    await expect(pending).rejects.toSatisfy(isCancelledRequest);
  });
});
