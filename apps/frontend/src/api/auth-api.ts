import type {
  CreateSessionRequest,
  RegisterUserRequest,
  SessionResponse,
  UserResponse,
} from '@platform/contracts';

import { request } from './http-client';
import { abortAll } from './latest-request';
import { tokenStore } from './token-store';

async function login(input: CreateSessionRequest): Promise<UserResponse> {
  const session = await request<SessionResponse>('/api/v1/sessions', {
    method: 'POST',
    body: input,
    auth: false,
  });

  tokenStore.save(session.tokens);

  return session.user;
}

async function register(input: RegisterUserRequest): Promise<UserResponse> {
  await request<UserResponse>('/api/v1/users', { method: 'POST', body: input, auth: false });

  return login({ email: input.email, password: input.password });
}

function fetchCurrentUser(signal?: AbortSignal): Promise<UserResponse> {
  return request<UserResponse>('/api/v1/users/me', { signal });
}

async function logout(): Promise<void> {
  abortAll();

  try {
    if (tokenStore.refreshToken()) {
      await request<void>('/api/v1/sessions/current', { method: 'DELETE' });
    }
  } catch {
    return;
  } finally {
    tokenStore.clear();
  }
}

function hasStoredSession(): boolean {
  return tokenStore.refreshToken() !== null;
}

export { fetchCurrentUser, hasStoredSession, login, logout, register };
