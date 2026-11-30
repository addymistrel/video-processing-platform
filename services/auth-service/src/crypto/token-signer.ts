import { createPrivateKey, createPublicKey } from 'node:crypto';

import type { UserRole } from '@platform/contracts';
import type { JSONWebKeySet } from 'jose';
import { exportJWK, importPKCS8, SignJWT } from 'jose';

const ALGORITHM = 'RS256';

interface TokenSignerOptions {
  readonly privateKeyBase64: string;
  readonly keyId: string;
  readonly issuer: string;
  readonly audience: string;
  readonly accessTokenTtlSeconds: number;
}

interface AccessTokenSubject {
  readonly id: string;
  readonly email: string;
  readonly role: UserRole;
}

interface TokenSigner {
  readonly accessTokenTtlSeconds: number;
  readonly signAccessToken: (subject: AccessTokenSubject, sessionId: string) => Promise<string>;
  readonly keySet: JSONWebKeySet;
}

async function createTokenSigner(options: TokenSignerOptions): Promise<TokenSigner> {
  const pem = Buffer.from(options.privateKeyBase64, 'base64').toString('utf8');
  const privateKey = await importPKCS8(pem, ALGORITHM);
  const publicJwk = await exportJWK(createPublicKey(createPrivateKey(pem)));

  return {
    accessTokenTtlSeconds: options.accessTokenTtlSeconds,
    keySet: { keys: [{ ...publicJwk, kid: options.keyId, alg: ALGORITHM, use: 'sig' }] },
    signAccessToken: (subject, sessionId) =>
      new SignJWT({ email: subject.email, role: subject.role, sid: sessionId })
        .setProtectedHeader({ alg: ALGORITHM, kid: options.keyId })
        .setSubject(subject.id)
        .setIssuer(options.issuer)
        .setAudience(options.audience)
        .setIssuedAt()
        .setExpirationTime(`${options.accessTokenTtlSeconds}s`)
        .sign(privateKey),
  };
}

export { createTokenSigner };

export type { AccessTokenSubject, TokenSigner, TokenSignerOptions };
