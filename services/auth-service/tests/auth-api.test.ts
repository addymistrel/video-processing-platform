import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

import type { TestContext } from './helpers.js';
import { createTestContext } from './helpers.js';

const CREDENTIALS = { email: 'ada@example.com', name: 'Ada', password: 'supersecret1' };

let context: TestContext;

async function register(email = CREDENTIALS.email): Promise<request.Response> {
  return request(context.app)
    .post('/api/v1/users')
    .send({ ...CREDENTIALS, email });
}

async function login(
  email = CREDENTIALS.email,
  password = CREDENTIALS.password,
): Promise<request.Response> {
  return request(context.app).post('/api/v1/sessions').send({ email, password });
}

beforeAll(async () => {
  context = await createTestContext();
});

describe('POST /api/v1/users', () => {
  it('registers a regular user without exposing the password hash', async () => {
    const response = await register();

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ email: 'ada@example.com', name: 'Ada', role: 'user' });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('rejects a duplicate email with 409', async () => {
    const response = await register();

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
  });

  it('normalises the email and validates the payload', async () => {
    const weak = await request(context.app)
      .post('/api/v1/users')
      .send({ email: 'not-an-email', name: '', password: 'short' });

    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
    expect((await register('  ADA@Example.com ')).status).toBe(409);
  });

  it('ignores a role sent by the client', async () => {
    const response = await request(context.app)
      .post('/api/v1/users')
      .send({ ...CREDENTIALS, email: 'sneaky@example.com', role: 'admin' });

    expect(response.body.role).toBe('user');
  });
});

describe('POST /api/v1/sessions', () => {
  it('logs in and returns the user with a token pair', async () => {
    const response = await login();

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('ada@example.com');
    expect(response.body.tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const wrongPassword = await login(CREDENTIALS.email, 'wrong-password');
    const unknownEmail = await login('nobody@example.com');

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });
});

describe('GET /api/v1/users/me', () => {
  it('returns the current user for a valid access token', async () => {
    const { body } = await login();
    const response = await request(context.app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${body.tokens.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.email).toBe('ada@example.com');
  });

  it('rejects missing and tampered tokens', async () => {
    const { body } = await login();

    expect((await request(context.app).get('/api/v1/users/me')).status).toBe(401);
    expect(
      (
        await request(context.app)
          .get('/api/v1/users/me')
          .set('Authorization', `Bearer ${body.tokens.accessToken}x`)
      ).status,
    ).toBe(401);
  });
});

describe('POST /api/v1/tokens', () => {
  it('rotates the refresh token and rejects the old one', async () => {
    const { body } = await login();
    const first = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: body.tokens.refreshToken });

    expect(first.status).toBe(201);
    expect(first.body.refreshToken).not.toBe(body.tokens.refreshToken);

    const replay = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: body.tokens.refreshToken });

    expect(replay.status).toBe(401);
  });

  it('revokes every session when a used refresh token is replayed', async () => {
    const { body } = await login();
    const rotated = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: body.tokens.refreshToken });

    await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: body.tokens.refreshToken });

    const afterReplay = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: rotated.body.refreshToken });

    expect(afterReplay.status).toBe(401);
  });

  it('rejects unknown refresh tokens', async () => {
    const response = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: 'nope' });

    expect(response.status).toBe(401);
  });
});

describe('DELETE /api/v1/sessions/current', () => {
  it('logs out by revoking the refresh token behind the access token', async () => {
    const { body } = await login();
    const logout = await request(context.app)
      .delete('/api/v1/sessions/current')
      .set('Authorization', `Bearer ${body.tokens.accessToken}`);

    expect(logout.status).toBe(204);

    const refresh = await request(context.app)
      .post('/api/v1/tokens')
      .send({ refreshToken: body.tokens.refreshToken });

    expect(refresh.status).toBe(401);
  });
});

describe('admin bootstrap', () => {
  it('creates an admin who can log in, and promotes an existing user', async () => {
    await context.userService.ensureAdmin({
      email: 'Root@Example.com',
      password: 'rootpassword1',
      name: 'Root',
    });
    await context.userService.ensureAdmin({
      email: 'ada@example.com',
      password: 'ignored-for-existing',
      name: 'Ignored',
    });

    const admin = await login('root@example.com', 'rootpassword1');
    const promoted = await login();

    expect(admin.body.user.role).toBe('admin');
    expect(promoted.body.user.role).toBe('admin');
  });
});

describe('jwks endpoint', () => {
  it('publishes the public signing key only', async () => {
    const response = await request(context.app).get('/.well-known/jwks.json');

    expect(response.status).toBe(200);
    expect(response.body.keys[0]).toMatchObject({ kty: 'RSA', kid: 'test-key', alg: 'RS256' });
    expect(response.body.keys[0].d).toBeUndefined();
  });
});
