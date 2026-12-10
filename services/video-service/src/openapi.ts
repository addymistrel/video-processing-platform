import type { JsonObject } from '@platform/http';

import { downloadsPath, listPath, statsPath, videoPath, viewsPath } from './openapi-paths.js';

function buildOpenApiDocument(): JsonObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Video Service',
      version: '1.0.0',
      description:
        'Video gallery, details, playback links, downloads, deletion and admin totals. ' +
        'Streams play from `/streams/{id}/master.m3u8` and thumbnails load from ' +
        '`/thumbnails/{id}.jpg`.',
    },
    servers: [{ url: '/' }],
    tags: [{ name: 'Videos' }, { name: 'Stats' }],
    paths: {
      '/api/v1/videos': listPath(),
      '/api/v1/videos/{id}': videoPath(),
      '/api/v1/videos/{id}/views': viewsPath(),
      '/api/v1/videos/{id}/downloads': downloadsPath(),
      '/api/v1/video-stats': statsPath(),
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  };
}

export { buildOpenApiDocument };
