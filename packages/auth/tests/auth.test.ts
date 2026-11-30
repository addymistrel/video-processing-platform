import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import type { JSONWebKeySet } from 'jose';
import express from 'express';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createErrorHandler } from '@platform/http';
import { createLogger } from '@platform/logger';

import { authenticate, createJwtVerifier, requireRole, requireUser } from '../src/index.js';

const ISSUER = 'https://auth.test';
const AUDIENCE = 'video-platform';

let keySet: JSONWebKeySet;
let sign: (claims: Record<string, unknown>, options?: { expires?: string }) => Promise<string>;

beforeAll(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');

  keySet = { keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }] };
  sign = (claims, options = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('user-1')
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(options.expires ?? '5m')
      .sign(privateKey);
});

function buildApp(): express.Express {
  const verifier = createJwtVerifier({ keySet, issuer: ISSUER, audience: AUDIENCE });
  const app = express();

  app.get('/me', authenticate(verifier), (req, res) => {
    res.json(requireUser(req));
  });
  app.get('/admin', authenticate(verifier), requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(createErrorHandler(createLogger({ service: 'test', level: 'silent' })));

  return app;
}

const claims = { email: 'a@b.co', role: 'user', sid: 'session-1' };

describe('authenticate', () => {
  it('attaches the user from a valid token', async () => {
    const response = await request(buildApp())
      .get('/me')
      .set('Authorization', `Bearer ${await sign(claims)}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: 'user-1',
      email: 'a@b.co',
      role: 'user',
      sessionId: 'session-1',
    });
  });

  it('rejects a missing header, expired tokens and wrong audience', async () => {
    const app = buildApp();
    const expired = await sign(claims, { expires: '-1m' });

    expect((await request(app).get('/me')).status).toBe(401);
    expect((await request(app).get('/me').set('Authorization', `Bearer ${expired}`)).status).toBe(
      401,
    );

    const otherAudience = createJwtVerifier({ keySet, issuer: ISSUER, audience: 'someone-else' });

    await expect(otherAudience.verify(await sign(claims))).rejects.toThrow();
  });

  it('rejects tokens missing required claims', async () => {
    const response = await request(buildApp())
      .get('/me')
      .set('Authorization', `Bearer ${await sign({ email: 'a@b.co' })}`);

    expect(response.status).toBe(401);
  });
});

describe('requireRole', () => {
  it('forbids users without the role and allows admins', async () => {
    const app = buildApp();
    const user = await sign(claims);
    const admin = await sign({ ...claims, role: 'admin' });

    expect((await request(app).get('/admin').set('Authorization', `Bearer ${user}`)).status).toBe(
      403,
    );
    expect((await request(app).get('/admin').set('Authorization', `Bearer ${admin}`)).status).toBe(
      200,
    );
  });
});
