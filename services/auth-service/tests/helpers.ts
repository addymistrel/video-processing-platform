import { generateKeyPairSync, randomUUID } from 'node:crypto';

import { createJwtVerifier } from '@platform/auth';
import type { NewRefreshToken, NewUser, RefreshToken, User } from '@platform/db';
import { ConflictError } from '@platform/errors';
import { createLogger } from '@platform/logger';
import type { Express } from 'express';

import { buildApp } from '../src/app.js';
import { createTokenSigner } from '../src/crypto/token-signer.js';
import type { RefreshTokenRepository } from '../src/sessions/refresh-token-repository.js';
import { SessionService } from '../src/sessions/session-service.js';
import type { UserRepository } from '../src/users/user-repository.js';
import { UserService } from '../src/users/user-service.js';

const ISSUER = 'https://auth.test';
const AUDIENCE = 'video-platform';
const REFRESH_TTL_SECONDS = 3600;

class InMemoryUserRepository implements UserRepository {
  public readonly rows = new Map<string, User>();

  public async findByEmail(email: string): Promise<User | null> {
    return [...this.rows.values()].find((user) => user.email === email) ?? null;
  }

  public async findById(id: string): Promise<User | null> {
    return this.rows.get(id) ?? null;
  }

  public async create(input: NewUser): Promise<User> {
    if (await this.findByEmail(input.email)) {
      throw new ConflictError({ message: 'Email is already registered' });
    }

    const now = new Date();
    const user: User = {
      id: randomUUID(),
      email: input.email,
      name: input.name,
      passwordHash: input.passwordHash,
      role: input.role ?? 'user',
      createdAt: now,
      updatedAt: now,
    };

    this.rows.set(user.id, user);

    return user;
  }

  public async setRole(id: string, role: User['role']): Promise<void> {
    const user = this.rows.get(id);

    if (user) {
      this.rows.set(id, { ...user, role });
    }
  }
}

class InMemoryRefreshTokenRepository implements RefreshTokenRepository {
  public readonly rows = new Map<string, RefreshToken>();

  public async create(input: NewRefreshToken): Promise<RefreshToken> {
    const token: RefreshToken = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      createdAt: new Date(),
    };

    this.rows.set(token.id, token);

    return token;
  }

  public async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return [...this.rows.values()].find((token) => token.tokenHash === tokenHash) ?? null;
  }

  public async rotate(currentId: string, next: NewRefreshToken): Promise<RefreshToken | null> {
    const current = this.rows.get(currentId);

    if (!current || current.revokedAt) {
      return null;
    }

    this.rows.set(currentId, { ...current, revokedAt: new Date() });

    return this.create(next);
  }

  public async revoke(id: string): Promise<void> {
    const token = this.rows.get(id);

    if (token && !token.revokedAt) {
      this.rows.set(id, { ...token, revokedAt: new Date() });
    }
  }

  public async revokeAllForUser(userId: string): Promise<void> {
    for (const token of [...this.rows.values()]) {
      if (token.userId === userId) {
        await this.revoke(token.id);
      }
    }
  }
}

interface TestContext {
  readonly app: Express;
  readonly users: InMemoryUserRepository;
  readonly refreshTokens: InMemoryRefreshTokenRepository;
  readonly userService: UserService;
}

function generatePrivateKeyBase64(): string {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  return Buffer.from(privateKey).toString('base64');
}

async function createTestContext(): Promise<TestContext> {
  const users = new InMemoryUserRepository();
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const signer = await createTokenSigner({
    privateKeyBase64: generatePrivateKeyBase64(),
    keyId: 'test-key',
    issuer: ISSUER,
    audience: AUDIENCE,
    accessTokenTtlSeconds: 900,
  });
  const userService = new UserService(users);
  const sessionService = new SessionService({
    users,
    refreshTokens,
    signer,
    refreshTokenTtlSeconds: REFRESH_TTL_SECONDS,
  });

  const app = buildApp({
    logger: createLogger({ service: 'auth-test', level: 'silent' }),
    userService,
    sessionService,
    signer,
    verifier: createJwtVerifier({ keySet: signer.keySet, issuer: ISSUER, audience: AUDIENCE }),
    trustProxyHops: 0,
    checks: {},
    isShuttingDown: () => false,
  });

  return { app, users, refreshTokens, userService };
}

export { AUDIENCE, createTestContext, generatePrivateKeyBase64, ISSUER };

export type { TestContext };
