import type { AuthTokens } from '@platform/contracts';
import axios from 'axios';
import type { AxiosRequestConfig } from 'axios';

import { ApiError, errorMessage, isCancelledRequest, toApiError } from './api-error';
import { startLatest } from './latest-request';
import { tokenStore } from './token-store';

declare module 'axios' {
  interface AxiosRequestConfig {
    skipAuth?: boolean;
    retried?: boolean;
  }
}

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface RequestOptions {
  readonly method?: HttpMethod;
  readonly body?: unknown;
  readonly auth?: boolean;
  readonly signal?: AbortSignal;
  readonly abortKey?: string | false;
}

const api = axios.create({ headers: { Accept: 'application/json' } });

type RefreshResult = 'refreshed' | 'rejected' | 'failed';

const REJECTED_REFRESH_STATUSES = new Set([400, 401, 403]);

let refreshing: Promise<RefreshResult> | null = null;
let onSessionExpired: () => void = () => undefined;

function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

function sessionUnavailable(): ApiError {
  return new ApiError(503, 'SESSION_UNAVAILABLE', 'Could not renew your session; please try again');
}

async function requestRefresh(refreshToken: string): Promise<RefreshResult> {
  try {
    const { data } = await api.post<AuthTokens>(
      '/api/v1/tokens',
      { refreshToken },
      { skipAuth: true },
    );

    tokenStore.save(data);

    return 'refreshed';
  } catch (error) {
    const rejected = error instanceof ApiError && REJECTED_REFRESH_STATUSES.has(error.status);

    return rejected ? 'rejected' : 'failed';
  }
}

function refreshTokens(): Promise<RefreshResult> {
  const refreshToken = tokenStore.refreshToken();

  if (!refreshToken) {
    return Promise.resolve('rejected');
  }

  refreshing ??= requestRefresh(refreshToken).finally(() => {
    refreshing = null;
  });

  return refreshing;
}

async function getAccessToken(): Promise<string | null> {
  const current = tokenStore.accessToken();

  if (current) {
    return current;
  }

  const result = await refreshTokens();

  if (result === 'failed') {
    throw sessionUnavailable();
  }

  return result === 'refreshed' ? tokenStore.accessToken() : null;
}

api.interceptors.request.use(async (config) => {
  const token = config.skipAuth ? null : await getAccessToken();

  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }

  return config;
});

api.interceptors.response.use(undefined, async (error: unknown) => {
  const config = axios.isAxiosError(error) ? error.config : undefined;
  const unauthorized = axios.isAxiosError(error) && error.response?.status === 401;

  if (!unauthorized || !config || config.skipAuth) {
    throw toApiError(error);
  }

  const result = config.retried ? 'rejected' : await refreshTokens();

  if (result === 'refreshed') {
    return api.request({ ...config, retried: true });
  }

  if (result === 'failed') {
    throw sessionUnavailable();
  }

  tokenStore.clear();
  onSessionExpired();
  throw toApiError(error);
});

function abortKeyFor(path: string, options: RequestOptions): string | null {
  if (options.abortKey !== undefined) {
    return options.abortKey || null;
  }

  return (options.method ?? 'GET') === 'GET' ? `GET ${path.split('?')[0]}` : null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const key = abortKeyFor(path, options);
  const latest = key ? startLatest(key, options.signal) : null;
  const config: AxiosRequestConfig = {
    url: path,
    method: options.method ?? 'GET',
    data: options.body,
    skipAuth: options.auth === false,
    signal: latest?.signal ?? options.signal,
  };

  try {
    const response = await api.request<T>(config);

    return (response.status === 204 ? undefined : response.data) as T;
  } finally {
    latest?.release();
  }
}

export {
  api,
  ApiError,
  errorMessage,
  getAccessToken,
  isCancelledRequest,
  request,
  setSessionExpiredHandler,
};

export type { HttpMethod, RequestOptions };
