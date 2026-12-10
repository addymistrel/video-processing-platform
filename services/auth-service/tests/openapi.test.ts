import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';

import type { TestContext } from './helpers.js';
import { createTestContext } from './helpers.js';

let context: TestContext;

beforeAll(async () => {
  context = await createTestContext();
});

describe('API documentation', () => {
  it('serves an OpenAPI document that covers every route', async () => {
    const response = await request(context.app).get('/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe('3.0.3');
    expect(Object.keys(response.body.paths)).toEqual([
      '/api/v1/users',
      '/api/v1/users/me',
      '/api/v1/sessions',
      '/api/v1/sessions/current',
      '/api/v1/tokens',
    ]);
  });

  it('generates request schemas from the validation schemas', async () => {
    const { body } = await request(context.app).get('/openapi.json');
    const schema = body.paths['/api/v1/users'].post.requestBody.content['application/json'].schema;

    expect(schema.required).toEqual(['email', 'name', 'password']);
    expect(schema.properties.email.format).toBe('email');
    expect(schema.properties.password.minLength).toBe(8);
  });

  it('marks protected operations with the bearer scheme', async () => {
    const { body } = await request(context.app).get('/openapi.json');

    expect(body.paths['/api/v1/users/me'].get.security).toEqual([{ bearerAuth: [] }]);
    expect(body.paths['/api/v1/sessions'].post.security).toBeUndefined();
  });

  it('serves the Swagger UI page', async () => {
    const response = await request(context.app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger-ui');
  });
});
