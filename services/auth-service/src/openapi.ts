import {
  authTokensSchema,
  createSessionRequestSchema,
  createTokenRequestSchema,
  errorResponseSchema,
  registerUserRequestSchema,
  sessionResponseSchema,
  userResponseSchema,
} from '@platform/contracts';
import { jsonContent } from '@platform/http';
import type { JsonObject } from '@platform/http';
import type { z } from 'zod';

const SECURED = [{ bearerAuth: [] }];

function requestBody(schema: z.ZodType): JsonObject {
  return { required: true, content: jsonContent(schema) };
}

function response(description: string, schema?: z.ZodType): JsonObject {
  return schema ? { description, content: jsonContent(schema) } : { description };
}

function failure(description: string): JsonObject {
  return response(description, errorResponseSchema);
}

function usersPaths(): JsonObject {
  return {
    '/api/v1/users': {
      post: {
        tags: ['Users'],
        summary: 'Register a new user',
        description: 'Always creates a regular `user`. Admin accounts are created by the operator.',
        requestBody: requestBody(registerUserRequestSchema),
        responses: {
          '201': response('User created', userResponseSchema),
          '400': failure('Validation error'),
          '409': failure('Email is already registered'),
        },
      },
    },
    '/api/v1/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get the current user',
        security: SECURED,
        responses: {
          '200': response('The authenticated user', userResponseSchema),
          '401': failure('Missing, invalid or expired access token'),
        },
      },
    },
  };
}

function sessionsPaths(): JsonObject {
  return {
    '/api/v1/sessions': {
      post: {
        tags: ['Sessions'],
        summary: 'Log in',
        description:
          'Returns the user and a token pair. Use `accessToken` with the Authorize button.',
        requestBody: requestBody(createSessionRequestSchema),
        responses: {
          '201': response('Logged in', sessionResponseSchema),
          '400': failure('Validation error'),
          '401': failure('Invalid email or password'),
        },
      },
    },
    '/api/v1/sessions/current': {
      delete: {
        tags: ['Sessions'],
        summary: 'Log out',
        description: 'Revokes the refresh token that belongs to the access token used.',
        security: SECURED,
        responses: {
          '204': response('Logged out'),
          '401': failure('Missing, invalid or expired access token'),
        },
      },
    },
  };
}

function tokensPaths(): JsonObject {
  return {
    '/api/v1/tokens': {
      post: {
        tags: ['Tokens'],
        summary: 'Exchange a refresh token for a new token pair',
        description:
          'The refresh token is single use. Replaying a used token revokes all sessions of the user.',
        requestBody: requestBody(createTokenRequestSchema),
        responses: {
          '201': response('New token pair', authTokensSchema),
          '400': failure('Validation error'),
          '401': failure('Invalid or expired refresh token'),
        },
      },
    },
  };
}

function buildOpenApiDocument(): JsonObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Auth Service',
      version: '1.0.0',
      description: 'Registration, login and token management for the video platform.',
    },
    servers: [{ url: '/' }],
    tags: [{ name: 'Users' }, { name: 'Sessions' }, { name: 'Tokens' }],
    paths: { ...usersPaths(), ...sessionsPaths(), ...tokensPaths() },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  };
}

export { buildOpenApiDocument };
