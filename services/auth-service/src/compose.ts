import type { JwtVerifier } from '@platform/auth';
import { createJwtVerifier } from '@platform/auth';
import type { Database } from '@platform/db';
import type { Logger } from '@platform/logger';

import type { AuthServiceConfig } from './config.js';
import type { TokenSigner } from './crypto/token-signer.js';
import { createTokenSigner } from './crypto/token-signer.js';
import { DrizzleRefreshTokenRepository } from './sessions/refresh-token-repository.js';
import { SessionService } from './sessions/session-service.js';
import { DrizzleUserRepository } from './users/user-repository.js';
import { UserService } from './users/user-service.js';

interface Services {
  readonly signer: TokenSigner;
  readonly verifier: JwtVerifier;
  readonly userService: UserService;
  readonly sessionService: SessionService;
}

async function ensureConfiguredAdmin(
  config: AuthServiceConfig,
  userService: UserService,
  logger: Logger,
): Promise<void> {
  if (!config.ADMIN_EMAIL || !config.ADMIN_PASSWORD) {
    return;
  }

  await userService.ensureAdmin({
    email: config.ADMIN_EMAIL,
    password: config.ADMIN_PASSWORD,
    name: config.ADMIN_NAME,
  });
  logger.info({ email: config.ADMIN_EMAIL }, 'admin account ensured');
}

function createSigner(config: AuthServiceConfig): Promise<TokenSigner> {
  return createTokenSigner({
    privateKeyBase64: config.AUTH_JWT_PRIVATE_KEY,
    keyId: config.AUTH_JWT_KEY_ID,
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    accessTokenTtlSeconds: config.ACCESS_TOKEN_TTL_SECONDS,
  });
}

async function createServices(
  config: AuthServiceConfig,
  db: Database,
  logger: Logger,
): Promise<Services> {
  const signer = await createSigner(config);
  const users = new DrizzleUserRepository(db);
  const userService = new UserService(users);
  const sessionService = new SessionService({
    users,
    refreshTokens: new DrizzleRefreshTokenRepository(db),
    signer,
    refreshTokenTtlSeconds: config.REFRESH_TOKEN_TTL_SECONDS,
  });

  await ensureConfiguredAdmin(config, userService, logger);

  return {
    signer,
    userService,
    sessionService,
    verifier: createJwtVerifier({
      keySet: signer.keySet,
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE,
    }),
  };
}

export { createServices };

export type { Services };
