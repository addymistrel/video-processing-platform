import { relations } from 'drizzle-orm';

import { processingJobs } from './processing-jobs.js';
import { videoRenditions } from './renditions.js';
import { videos } from './videos.js';

const videosRelations = relations(videos, ({ many }) => ({
  jobs: many(processingJobs),
  renditions: many(videoRenditions),
}));

const processingJobsRelations = relations(processingJobs, ({ one }) => ({
  video: one(videos, { fields: [processingJobs.videoId], references: [videos.id] }),
}));

const videoRenditionsRelations = relations(videoRenditions, ({ one }) => ({
  video: one(videos, { fields: [videoRenditions.videoId], references: [videos.id] }),
}));

export { processingJobsRelations, videoRenditionsRelations, videosRelations };
