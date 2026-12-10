import type { AuthTokens } from '@platform/contracts';

const REFRESH_TOKEN_KEY = 'video-platform.refresh-token';
const EXPIRY_MARGIN_MS = 30_000;

interface AccessToken {
  readonly token: string;
  readonly expiresAt: number;
}

let access: AccessToken | null = null;

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStorage(value: string | null): void {
  try {
    if (value) {
      window.localStorage.setItem(REFRESH_TOKEN_KEY, value);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  } catch {
    return;
  }
}

const tokenStore = {
  accessToken(now = Date.now()): string | null {
    return access && access.expiresAt - EXPIRY_MARGIN_MS > now ? access.token : null;
  },
  refreshToken(): string | null {
    return readStorage();
  },
  save(tokens: AuthTokens, now = Date.now()): void {
    access = { token: tokens.accessToken, expiresAt: now + tokens.expiresIn * 1000 };
    writeStorage(tokens.refreshToken);
  },
  clear(): void {
    access = null;
    writeStorage(null);
  },
};

export { tokenStore };
