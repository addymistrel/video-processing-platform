import type { AuthTokens, SessionResponse } from '@platform/contracts';
import type { User } from '@platform/db';
import { AuthError } from '@platform/errors';

import { hashPassword, verifyPassword } from '../crypto/password.js';
import { generateRefreshToken, hashRefreshToken } from '../crypto/refresh-token.js';
import type { TokenSigner } from '../crypto/token-signer.js';
import type { UserRepository } from '../users/user-repository.js';
import { toUserResponse } from '../users/user-service.js';
import type { RefreshTokenRepository } from './refresh-token-repository.js';

interface SessionServiceDeps {
  readonly users: UserRepository;
  readonly refreshTokens: RefreshTokenRepository;
  readonly signer: TokenSigner;
  readonly refreshTokenTtlSeconds: number;
}

const INVALID_CREDENTIALS = 'Invalid email or password';
const INVALID_REFRESH_TOKEN = 'Invalid or expired refresh token';

class SessionService {
  private readonly users: UserRepository;
  private readonly refreshTokens: RefreshTokenRepository;
  private readonly signer: TokenSigner;
  private readonly refreshTokenTtlMs: number;
  private readonly dummyHash: Promise<string>;

  public constructor(deps: SessionServiceDeps) {
    this.users = deps.users;
    this.refreshTokens = deps.refreshTokens;
    this.signer = deps.signer;
    this.refreshTokenTtlMs = deps.refreshTokenTtlSeconds * 1000;
    this.dummyHash = hashPassword('not-a-real-password');
  }

  public async login(email: string, password: string): Promise<SessionResponse> {
    const user = await this.users.findByEmail(email);
    const valid = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));

    if (!user || !valid) {
      throw new AuthError({ message: INVALID_CREDENTIALS });
    }

    return { user: toUserResponse(user), tokens: await this.startSession(user) };
  }

  public async refresh(refreshToken: string): Promise<AuthTokens> {
    const stored = await this.refreshTokens.findByHash(hashRefreshToken(refreshToken));

    if (!stored) {
      throw new AuthError({ message: INVALID_REFRESH_TOKEN });
    }

    if (stored.revokedAt) {
      await this.refreshTokens.revokeAllForUser(stored.userId);
      throw new AuthError({ message: INVALID_REFRESH_TOKEN });
    }

    const user = await this.users.findById(stored.userId);

    if (stored.expiresAt.getTime() <= Date.now() || !user) {
      throw new AuthError({ message: INVALID_REFRESH_TOKEN });
    }

    return this.rotateSession(stored.id, user);
  }

  public async logout(sessionId: string): Promise<void> {
    await this.refreshTokens.revoke(sessionId);
  }

  private async startSession(user: User): Promise<AuthTokens> {
    const generated = generateRefreshToken();
    const stored = await this.refreshTokens.create({
      userId: user.id,
      tokenHash: generated.tokenHash,
      expiresAt: new Date(Date.now() + this.refreshTokenTtlMs),
    });

    return this.buildTokens(user, stored.id, generated.token);
  }

  private async rotateSession(currentId: string, user: User): Promise<AuthTokens> {
    const generated = generateRefreshToken();
    const next = await this.refreshTokens.rotate(currentId, {
      userId: user.id,
      tokenHash: generated.tokenHash,
      expiresAt: new Date(Date.now() + this.refreshTokenTtlMs),
    });

    if (!next) {
      throw new AuthError({ message: INVALID_REFRESH_TOKEN });
    }

    return this.buildTokens(user, next.id, generated.token);
  }

  private async buildTokens(
    user: User,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthTokens> {
    return {
      accessToken: await this.signer.signAccessToken(user, sessionId),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.signer.accessTokenTtlSeconds,
    };
  }
}

export { SessionService };

export type { SessionServiceDeps };
