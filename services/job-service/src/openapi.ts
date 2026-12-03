import {
  errorResponseSchema,
  JOB_STATUSES,
  JOB_TYPES,
  jobPageSchema,
  jobRetrySchema,
  jobSchema,
  jobStatsSchema,
} from '@platform/contracts';
import { jsonContent } from '@platform/http';
import type { JsonObject } from '@platform/http';
import type { z } from 'zod';

const SECURED = [{ bearerAuth: [] }];
const ID_PARAMETER = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

const QUERY_PARAMETERS: readonly [string, JsonObject][] = [
  ['status', { type: 'string', enum: JOB_STATUSES }],
  ['type', { type: 'string', enum: JOB_TYPES }],
  ['videoId', { type: 'string', format: 'uuid' }],
  ['page', { type: 'integer', minimum: 1, default: 1 }],
  ['limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }],
];

function response(description: string, schema?: z.ZodType): JsonObject {
  return schema ? { description, content: jsonContent(schema) } : { description };
}

function failure(description: string): JsonObject {
  return response(description, errorResponseSchema);
}

const UNAUTHORIZED = failure('Missing, invalid or expired access token');
const ADMINS_ONLY = failure('Admins only');
const NOT_FOUND = failure('Job not found, or not yours');

function jobsPaths(): JsonObject {
  return {
    '/api/v1/jobs': {
      get: {
        tags: ['Jobs'],
        summary: 'List processing jobs (admins)',
        description: 'Newest activity first. Filter by status to find RUNNING or DEAD jobs.',
        security: SECURED,
        parameters: QUERY_PARAMETERS.map(([name, schema]) => ({ name, in: 'query', schema })),
        responses: {
          '200': response('A page of jobs', jobPageSchema),
          '400': failure('Invalid query'),
          '401': UNAUTHORIZED,
          '403': ADMINS_ONLY,
        },
      },
    },
    '/api/v1/jobs/{id}': {
      get: {
        tags: ['Jobs'],
        summary: 'Get one job (owner of the video or admin)',
        security: SECURED,
        parameters: [ID_PARAMETER],
        responses: { '200': response('The job', jobSchema), '401': UNAUTHORIZED, '404': NOT_FOUND },
      },
    },
  };
}

function retryPaths(): JsonObject {
  return {
    '/api/v1/jobs/{id}/retries': {
      post: {
        tags: ['Jobs'],
        summary: 'Retry a dead job',
        description:
          'Moves the job message from the dead-letter queue back to the work queue (or publishes ' +
          'a new one if it is gone), resets the job to PENDING and the video to QUEUED. The ' +
          'pipeline then carries on from this step.',
        security: SECURED,
        parameters: [ID_PARAMETER],
        responses: {
          '202': response('Job queued again', jobRetrySchema),
          '401': UNAUTHORIZED,
          '404': NOT_FOUND,
          '409': failure('The job is not DEAD'),
        },
      },
    },
  };
}

function statsPaths(): JsonObject {
  return {
    '/api/v1/job-stats': {
      get: {
        tags: ['Stats'],
        summary: 'Job counts, queue depth and average step time (admins)',
        security: SECURED,
        responses: {
          '200': response('Job totals', jobStatsSchema),
          '401': UNAUTHORIZED,
          '403': ADMINS_ONLY,
        },
      },
    },
  };
}

function buildOpenApiDocument(): JsonObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Job Service',
      version: '1.0.0',
      description: 'Processing job monitoring, retries of dead jobs and queue statistics.',
    },
    servers: [{ url: '/' }],
    tags: [{ name: 'Jobs' }, { name: 'Stats' }],
    paths: { ...jobsPaths(), ...retryPaths(), ...statsPaths() },
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    },
  };
}

export { buildOpenApiDocument };
