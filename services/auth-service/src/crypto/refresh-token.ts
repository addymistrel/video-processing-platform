import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 48;

interface GeneratedRefreshToken {
  readonly token: string;
  readonly tokenHash: string;
}

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken(): GeneratedRefreshToken {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');

  return { token, tokenHash: hashRefreshToken(token) };
}

export { generateRefreshToken, hashRefreshToken };

export type { GeneratedRefreshToken };
