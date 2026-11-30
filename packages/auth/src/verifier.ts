import type { UserRole } from '@platform/contracts';
import { userRoleSchema } from '@platform/contracts';
import { AuthError } from '@platform/errors';
import type { JSONWebKeySet, JWTVerifyGetKey } from 'jose';
import { createLocalJWKSet, createRemoteJWKSet, jwtVerify } from 'jose';

interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly role: UserRole;
  readonly sessionId: string;
}

type JwtKeySource = { readonly jwksUrl: string } | { readonly keySet: JSONWebKeySet };

type JwtVerifierOptions = JwtKeySource & {
  readonly issuer: string;
  readonly audience: string;
};

interface JwtVerifier {
  readonly verify: (token: string) => Promise<AuthenticatedUser>;
}

const JWKS_COOLDOWN_MS = 30_000;
const JWKS_CACHE_MAX_AGE_MS = 10 * 60_000;

function toAuthenticatedUser(payload: Record<string, unknown>): AuthenticatedUser {
  const role = userRoleSchema.safeParse(payload['role']);
  const { sub, email, sid } = payload;

  if (
    !role.success ||
    typeof sub !== 'string' ||
    typeof email !== 'string' ||
    typeof sid !== 'string'
  ) {
    throw new AuthError({ message: 'Invalid access token' });
  }

  return { id: sub, email, role: role.data, sessionId: sid };
}

function resolveKeys(options: JwtVerifierOptions): JWTVerifyGetKey {
  if ('keySet' in options) {
    return createLocalJWKSet(options.keySet);
  }

  return createRemoteJWKSet(new URL(options.jwksUrl), {
    cooldownDuration: JWKS_COOLDOWN_MS,
    cacheMaxAge: JWKS_CACHE_MAX_AGE_MS,
  });
}

function createJwtVerifier(options: JwtVerifierOptions): JwtVerifier {
  const keys = resolveKeys(options);

  return {
    verify: async (token) => {
      try {
        const { payload } = await jwtVerify(token, keys, {
          issuer: options.issuer,
          audience: options.audience,
          algorithms: ['RS256'],
        });

        return toAuthenticatedUser(payload);
      } catch (error) {
        if (error instanceof AuthError) {
          throw error;
        }

        throw new AuthError({ message: 'Invalid or expired access token', cause: error });
      }
    },
  };
}

export { createJwtVerifier };

export type { AuthenticatedUser, JwtKeySource, JwtVerifier, JwtVerifierOptions };
