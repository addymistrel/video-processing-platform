import { JOB_STATUSES, JOB_TYPES, RENDITIONS, VIDEO_STATUSES } from '@platform/contracts';
import { pgEnum } from 'drizzle-orm/pg-core';

const videoStatusEnum = pgEnum('video_status', VIDEO_STATUSES);

const jobStatusEnum = pgEnum('job_status', JOB_STATUSES);

const jobTypeEnum = pgEnum('job_type', JOB_TYPES);

const renditionEnum = pgEnum('rendition', RENDITIONS);

export { jobStatusEnum, jobTypeEnum, renditionEnum, videoStatusEnum };
