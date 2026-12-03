import {
  createDownloadBodySchema,
  downloadSchema,
  errorResponseSchema,
  RENDITIONS,
  updateVideoBodySchema,
  VIDEO_SORT_FIELDS,
  VIDEO_STATUSES,
  videoDetailsSchema,
  videoPageSchema,
  videoStatsSchema,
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

const QUERY_PARAMETERS: readonly [string, JsonObject, string][] = [
  ['q', { type: 'string', maxLength: 200 }, 'Search the title (case-insensitive)'],
  ['status', { type: 'string', enum: VIDEO_STATUSES }, 'Only videos with this status'],
  ['ownerId', { type: 'string', format: 'uuid' }, 'Admins only: videos of one user'],
  ['minHeight', { type: 'integer', minimum: 1 }, 'Source height at least (720 = 720p+)'],
  ['maxHeight', { type: 'integer', minimum: 1 }, 'Source height at most'],
  ['minDuration', { type: 'number', minimum: 0 }, 'Duration in seconds at least'],
  ['maxDuration', { type: 'number', minimum: 0 }, 'Duration in seconds at most'],
  ['createdFrom', { type: 'string', format: 'date-time' }, 'Uploaded at or after'],
  ['createdTo', { type: 'string', format: 'date-time' }, 'Uploaded at or before'],
  ['sort', { type: 'string', enum: VIDEO_SORT_FIELDS, default: 'createdAt' }, 'Sort field'],
  ['order', { type: 'string', enum: ['asc', 'desc'], default: 'desc' }, 'Sort direction'],
  ['page', { type: 'integer', minimum: 1, default: 1 }, 'Page number'],
  ['limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }, 'Page size'],
];

function response(description: string, schema?: z.ZodType): JsonObject {
  return schema ? { description, content: jsonContent(schema) } : { description };
}

function failure(description: string): JsonObject {
  return response(description, errorResponseSchema);
}

function body(schema: z.ZodType, required = true): JsonObject {
  return { required, content: jsonContent(schema) };
}

const UNAUTHORIZED = failure('Missing, invalid or expired access token');
const NOT_FOUND = failure('Video not found, or not yours');

function listPath(): JsonObject {
  return {
    get: {
      tags: ['Videos'],
      summary: 'List videos with search, filters, sorting and pages',
      description: 'Users see their own videos; admins see every video.',
      security: SECURED,
      parameters: QUERY_PARAMETERS.map(([name, schema, description]) => ({
        name,
        in: 'query',
        required: false,
        schema,
        description,
      })),
      responses: {
        '200': response('A page of videos', videoPageSchema),
        '400': failure('Invalid query'),
        '401': UNAUTHORIZED,
      },
    },
  };
}

const VIDEO_OPERATION = { tags: ['Videos'], security: SECURED, parameters: [ID_PARAMETER] };

function videoPath(): JsonObject {
  return {
    get: {
      ...VIDEO_OPERATION,
      summary: 'Get a video with metadata, renditions and job progress',
      responses: {
        '200': response('The video', videoDetailsSchema),
        '401': UNAUTHORIZED,
        '404': NOT_FOUND,
      },
    },
    ...videoChangePaths(),
  };
}

function videoChangePaths(): JsonObject {
  return {
    patch: {
      ...VIDEO_OPERATION,
      summary: 'Rename a video',
      requestBody: body(updateVideoBodySchema),
      responses: {
        '200': response('The updated video', videoDetailsSchema),
        '400': failure('Invalid title'),
        '401': UNAUTHORIZED,
        '404': NOT_FOUND,
      },
    },
    delete: {
      ...VIDEO_OPERATION,
      summary: 'Delete a video and all of its files',
      responses: {
        '204': response('Deleted'),
        '401': UNAUTHORIZED,
        '404': NOT_FOUND,
        '409': failure('The video is still uploading or processing'),
      },
    },
  };
}

function viewsPath(): JsonObject {
  return {
    post: {
      tags: ['Videos'],
      summary: 'Count one view of a ready video',
      security: SECURED,
      parameters: [ID_PARAMETER],
      responses: {
        '204': response('View counted'),
        '401': UNAUTHORIZED,
        '404': NOT_FOUND,
        '409': failure('The video is not ready'),
      },
    },
  };
}

function downloadsPath(): JsonObject {
  return {
    post: {
      tags: ['Videos'],
      summary: 'Create a short-lived download link',
      description: `Leave \`rendition\` out for the original file, or pass one of ${RENDITIONS.join(', ')}.`,
      security: SECURED,
      parameters: [ID_PARAMETER],
      requestBody: body(createDownloadBodySchema, false),
      responses: {
        '201': response('Signed download link', downloadSchema),
        '401': UNAUTHORIZED,
        '404': failure('Video or file not found'),
        '409': failure('The original is still uploading'),
      },
    },
  };
}

function statsPath(): JsonObject {
  return {
    get: {
      tags: ['Stats'],
      summary: 'Totals for the admin dashboard',
      security: SECURED,
      responses: {
        '200': response('Video totals', videoStatsSchema),
        '401': UNAUTHORIZED,
        '403': failure('Admins only'),
      },
    },
  };
}

export { downloadsPath, listPath, statsPath, videoPath, viewsPath };
