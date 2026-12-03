import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireUser } from '@platform/auth';
import {
  createDownloadBodySchema,
  listVideosQuerySchema,
  updateVideoBodySchema,
} from '@platform/contracts';
import { parseOrThrow } from '@platform/http';
import type { Request } from 'express';
import { Router } from 'express';
import { z } from 'zod';

import type { VideoService } from './video-service.js';

const videoIdSchema = z.uuid();

function videoId(req: Request): string {
  return parseOrThrow(videoIdSchema, req.params['id']);
}

function createVideoRouter(videoService: VideoService, verifier: JwtVerifier): Router {
  const router = Router();

  router.use(authenticate(verifier));

  router.get('/', async (req, res) => {
    const query = parseOrThrow(listVideosQuerySchema, req.query);

    res.json(await videoService.list(requireUser(req), query));
  });

  router.get('/:id', async (req, res) => {
    res.json(await videoService.get(requireUser(req), videoId(req)));
  });

  router.patch('/:id', async (req, res) => {
    const body = parseOrThrow(updateVideoBodySchema, req.body);

    res.json(await videoService.update(requireUser(req), videoId(req), body));
  });

  router.delete('/:id', async (req, res) => {
    await videoService.remove(requireUser(req), videoId(req));
    res.status(204).end();
  });

  router.post('/:id/views', async (req, res) => {
    await videoService.recordView(requireUser(req), videoId(req));
    res.status(204).end();
  });

  router.post('/:id/downloads', async (req, res) => {
    const body = parseOrThrow(createDownloadBodySchema, req.body ?? {});

    res.status(201).json(await videoService.createDownload(requireUser(req), videoId(req), body));
  });

  return router;
}

export { createVideoRouter };
