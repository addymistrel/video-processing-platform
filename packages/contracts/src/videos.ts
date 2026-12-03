import { z } from 'zod';

import { jobStatusSchema, jobTypeSchema, renditionSchema, videoStatusSchema } from './enums.js';

const VIDEO_SORT_FIELDS = [
  'createdAt',
  'title',
  'durationSeconds',
  'sizeBytes',
  'viewCount',
] as const;

const MAX_TITLE_LENGTH = 200;

const listVideosQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(MAX_TITLE_LENGTH).optional(),
    status: videoStatusSchema.optional(),
    ownerId: z.uuid().optional(),
    minHeight: z.coerce.number().int().min(1).optional(),
    maxHeight: z.coerce.number().int().min(1).optional(),
    minDuration: z.coerce.number().min(0).optional(),
    maxDuration: z.coerce.number().min(0).optional(),
    createdFrom: z.iso.datetime({ offset: true }).optional(),
    createdTo: z.iso.datetime({ offset: true }).optional(),
    sort: z.enum(VIDEO_SORT_FIELDS).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine((query) => (query.minHeight ?? 0) <= (query.maxHeight ?? Infinity), {
    message: 'minHeight must not be greater than maxHeight',
    path: ['minHeight'],
  })
  .refine((query) => (query.minDuration ?? 0) <= (query.maxDuration ?? Infinity), {
    message: 'minDuration must not be greater than maxDuration',
    path: ['minDuration'],
  });

const videoSummarySchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  title: z.string(),
  status: videoStatusSchema,
  sizeBytes: z.number().int().nonnegative(),
  durationSeconds: z.number().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  viewCount: z.number().int().nonnegative(),
  downloadCount: z.number().int().nonnegative(),
  thumbnailUrl: z.string().nullable(),
  streamUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

const videoRenditionSchema = z.object({
  rendition: renditionSchema,
  width: z.number().int(),
  height: z.number().int(),
  bitrate: z.number().int(),
  sizeBytes: z.number().int().nonnegative(),
});

const videoJobSchema = z.object({
  id: z.uuid(),
  type: jobTypeSchema,
  status: jobStatusSchema,
  progress: z.number().int().min(0).max(100),
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
  startedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
});

const videoDetailsSchema = videoSummarySchema.extend({
  originalFilename: z.string(),
  contentType: z.string(),
  videoCodec: z.string().nullable(),
  audioCodec: z.string().nullable(),
  bitrate: z.number().int().nullable(),
  processingStartedAt: z.iso.datetime().nullable(),
  processedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
  renditions: z.array(videoRenditionSchema),
  jobs: z.array(videoJobSchema),
});

const videoPageSchema = z.object({
  items: z.array(videoSummarySchema),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});

const updateVideoBodySchema = z.strictObject({
  title: z.string().trim().min(1).max(MAX_TITLE_LENGTH),
});

const createDownloadBodySchema = z.strictObject({
  rendition: renditionSchema.optional(),
});

const downloadSchema = z.object({
  url: z.string(),
  filename: z.string(),
  expiresAt: z.iso.datetime(),
});

const videoStatsSchema = z.object({
  totalVideos: z.number().int().nonnegative(),
  byStatus: z.record(videoStatusSchema, z.number().int().nonnegative()),
  originalBytes: z.number().int().nonnegative(),
  renditionBytes: z.number().int().nonnegative(),
  totalViews: z.number().int().nonnegative(),
  totalDownloads: z.number().int().nonnegative(),
  averageProcessingSeconds: z.number().nonnegative().nullable(),
  totalDurationSeconds: z.number().nonnegative(),
});

type ListVideosQuery = z.output<typeof listVideosQuerySchema>;
type VideoSummary = z.infer<typeof videoSummarySchema>;
type VideoDetails = z.infer<typeof videoDetailsSchema>;
type VideoPage = z.infer<typeof videoPageSchema>;
type UpdateVideoBody = z.infer<typeof updateVideoBodySchema>;
type CreateDownloadBody = z.infer<typeof createDownloadBodySchema>;
type Download = z.infer<typeof downloadSchema>;
type VideoStats = z.infer<typeof videoStatsSchema>;
type VideoSortField = (typeof VIDEO_SORT_FIELDS)[number];

export {
  createDownloadBodySchema,
  downloadSchema,
  listVideosQuerySchema,
  MAX_TITLE_LENGTH,
  updateVideoBodySchema,
  VIDEO_SORT_FIELDS,
  videoDetailsSchema,
  videoJobSchema,
  videoPageSchema,
  videoRenditionSchema,
  videoStatsSchema,
  videoSummarySchema,
};

export type {
  CreateDownloadBody,
  Download,
  ListVideosQuery,
  UpdateVideoBody,
  VideoDetails,
  VideoPage,
  VideoSortField,
  VideoStats,
  VideoSummary,
};
