# 2. One RabbitMQ message per pipeline step, with retry and dead-letter queues

**Status:** accepted

## Context

Processing a video takes minutes and can fail part-way (bad input, out of memory, a restarted
container). A crash must not lose work, and a broken file must not block the queue.

## Decision

- Each step (`PROBE`, `THUMBNAIL`, `TRANSCODE`, `HLS`) is its own message on `video.process`. When
  a step succeeds the worker publishes the next one.
- Messages are acknowledged only after the step's result is saved. Workers take
  `RABBITMQ_PREFETCH` messages at a time (default 1).
- A failed step is published to `video.process.retry`, a queue with a message TTL
  (`RABBITMQ_RETRY_DELAY_MS`, default 15 s) that dead-letters back into `video.process`. The job is
  `FAILED` while it waits.
- After `RABBITMQ_MAX_ATTEMPTS` (default 3), or right away for errors that cannot succeed
  (unreadable file, missing original), the message goes to `video.process.dlq`. The job becomes
  `DEAD` and the video `FAILED`.
- Steps are idempotent: a step that already succeeded is skipped, and outputs overwrite the same
  object keys.
- `job-service` retries a dead job by moving its message from the dead-letter queue back to
  `video.process`, or publishing a new one if it is gone.

## Consequences

- A retry starts again from the failed step, not from the beginning.
- Retry delay needs no plugin or scheduler, only queue arguments.
- Job state lives in Postgres and queue state in RabbitMQ; the dashboard shows both.
