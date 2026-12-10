import type { ConnectOptions, RabbitConnection } from './connection.js';
import { connectRabbit } from './connection.js';

import type { ConsumeJobsOptions, ConsumerLogger, JobConsumer, JobContext } from './consumer.js';
import { consumeJobs } from './consumer.js';

import type { QueueStats } from './dead-letters.js';
import { getQueueStats, requeueDeadLetters } from './dead-letters.js';

import type { NewJobInput } from './publisher.js';
import { publishJob } from './publisher.js';

import type { RetryDecision } from './retry-policy.js';
import { DEFAULT_MAX_ATTEMPTS, decideRetry, NonRetryableJobError } from './retry-policy.js';

import type { TopologyOptions } from './topology.js';
import {
  assertTopology,
  DEFAULT_RETRY_DELAY_MS,
  EXCHANGES,
  PROCESS_ROUTING_KEY,
  QUEUES,
} from './topology.js';

export {
  assertTopology,
  connectRabbit,
  consumeJobs,
  DEFAULT_MAX_ATTEMPTS,
  DEFAULT_RETRY_DELAY_MS,
  decideRetry,
  EXCHANGES,
  getQueueStats,
  NonRetryableJobError,
  PROCESS_ROUTING_KEY,
  publishJob,
  QUEUES,
  requeueDeadLetters,
};

export type {
  ConnectOptions,
  ConsumeJobsOptions,
  ConsumerLogger,
  JobConsumer,
  JobContext,
  NewJobInput,
  QueueStats,
  RabbitConnection,
  RetryDecision,
  TopologyOptions,
};
