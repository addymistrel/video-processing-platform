# 6. Stats from SQL aggregates and progress by polling

**Status:** accepted

## Context

The dashboard needs totals (videos, storage, views, downloads, processing time) and job counts.
Users need upload and processing progress.

## Decision

- `/api/v1/video-stats` and `/api/v1/job-stats` compute totals with SQL aggregate queries on each
  request. Queue depth and worker count come from RabbitMQ.
- Redis runs in the stack but is not used yet; it can cache the stats responses if the tables grow
  large enough for the aggregates to get slow.
- The frontend polls instead of using push: every 4 s while a video in view is processing, and
  every 10 s on the dashboard. A new request for the same resource cancels the previous one.

## Consequences

- Stats are always exact and there is no cache to invalidate.
- Polling needs no extra service; progress can lag by a few seconds.
