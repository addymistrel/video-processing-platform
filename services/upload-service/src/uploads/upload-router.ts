import type { JwtVerifier } from '@platform/auth';
import { authenticate, requireUser } from '@platform/auth';
import { parseOrThrow } from '@platform/http';
import { Router } from 'express';
import { z } from 'zod';

import type { FileReceiver } from './receive-files.js';
import type { UploadService } from './upload-service.js';

const uploadIdSchema = z.uuid();

function createUploadRouter(
  uploadService: UploadService,
  receiveFiles: FileReceiver,
  verifier: JwtVerifier,
): Router {
  const router = Router();

  router.use(authenticate(verifier));

  router.post('/', async (req, res) => {
    const files = await receiveFiles(req, res);

    res.status(202).json(await uploadService.accept(requireUser(req), files));
  });

  router.get('/:id', async (req, res) => {
    const id = parseOrThrow(uploadIdSchema, req.params['id']);

    res.json(await uploadService.get(requireUser(req), id));
  });

  return router;
}

export { createUploadRouter };
