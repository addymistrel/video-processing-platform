import { z } from 'zod';

import { videoStatusSchema } from './enums.js';

const MAX_PART_COUNT = 10_000;

const UPLOAD_FIELD_NAME = 'files';

const uploadSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  originalFilename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  status: videoStatusSchema,
  createdAt: z.iso.datetime(),
});

const createUploadsResponseSchema = z.object({
  uploads: z.array(uploadSchema),
});

type Upload = z.infer<typeof uploadSchema>;
type CreateUploadsResponse = z.infer<typeof createUploadsResponseSchema>;

export { createUploadsResponseSchema, MAX_PART_COUNT, UPLOAD_FIELD_NAME, uploadSchema };

export type { CreateUploadsResponse, Upload };
