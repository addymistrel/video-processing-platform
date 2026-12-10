import {
  createUploadsResponseSchema,
  errorResponseSchema,
  UPLOAD_FIELD_NAME,
  uploadSchema,
} from '@platform/contracts';
import { jsonContent } from '@platform/http';
import type { JsonObject } from '@platform/http';
import type { z } from 'zod';

const SECURED = [{ bearerAuth: [] }];

interface UploadLimitsDoc {
  readonly maxFiles: number;
  readonly maxFileBytes: number;
  readonly chunkThresholdBytes: number;
}

function response(description: string, schema?: z.ZodType): JsonObject {
  return schema ? { description, content: jsonContent(schema) } : { description };
}

function failure(description: string): JsonObject {
  return response(description, errorResponseSchema);
}

function filesBody(limits: UploadLimitsDoc): JsonObject {
  return {
    required: true,
    content: {
      'multipart/form-data': {
        schema: {
          type: 'object',
          required: [UPLOAD_FIELD_NAME],
          properties: {
            [UPLOAD_FIELD_NAME]: {
              type: 'array',
              minItems: 1,
              maxItems: limits.maxFiles,
              items: { type: 'string', format: 'binary' },
            },
          },
        },
      },
    },
  };
}

function createPath(limits: UploadLimitsDoc): JsonObject {
  return {
    post: {
      tags: ['Uploads'],
      summary: 'Upload one or more videos',
      description:
        `Send up to ${limits.maxFiles} videos (at most ${limits.maxFileBytes} bytes each) in ` +
        `the \`${UPLOAD_FIELD_NAME}\` field. The files are saved to a temp folder and the ` +
        'request returns at once with status `UPLOADING`. A pool of upload workers then moves ' +
        `each file to object storage, in chunks when it is larger than ` +
        `${limits.chunkThresholdBytes} bytes, and queues it for processing (\`QUEUED\`, or ` +
        '`FAILED`). Poll `GET /api/v1/uploads/{id}` for the status.',
      security: SECURED,
      requestBody: filesBody(limits),
      responses: {
        '202': response(
          'Files received; transfer to storage has started',
          createUploadsResponseSchema,
        ),
        '400': failure('No files, too many files, or a file is not a video'),
        '401': failure('Missing, invalid or expired access token'),
        '413': failure('A file is larger than the allowed maximum'),
      },
    },
  };
}

function uploadPath(): JsonObject {
  return {
    get: {
      tags: ['Uploads'],
      summary: 'Get the status of an upload',
      security: SECURED,
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      ],
      responses: {
        '200': response('The upload', uploadSchema),
        '400': failure('Invalid id'),
        '401': failure('Missing, invalid or expired access token'),
        '404': failure('Upload not found'),
      },
    },
  };
}

function buildOpenApiDocument(limits: UploadLimitsDoc): JsonObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Upload Service',
      version: '1.0.0',
      description: 'Multi-file video uploads, moved to object storage by an elastic worker pool.',
    },
    servers: [{ url: '/' }],
    tags: [{ name: 'Uploads' }],
    paths: {
      '/api/v1/uploads': createPath(limits),
      '/api/v1/uploads/{id}': uploadPath(),
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  };
}

export { buildOpenApiDocument };

export type { UploadLimitsDoc };
