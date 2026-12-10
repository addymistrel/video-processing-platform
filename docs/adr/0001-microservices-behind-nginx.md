# 1. Microservices behind an nginx gateway

**Status:** accepted

## Context

The platform has clearly separate jobs: accounts, uploads, the video library, job monitoring and
CPU-heavy media processing. Processing must scale on its own without scaling the APIs.

## Decision

- Five Node.js services: `auth-service`, `upload-service`, `video-service`, `job-service` and
  `worker`. Each has its own container, config and OpenAPI document.
- nginx is the only public entry point (port 8080). It routes `/api/v1/*` by resource, serves the
  React build, and serves files from object storage. There is no gateway service.
- The services share one Neon Postgres database through `@platform/db` (Drizzle). Each service
  writes only the tables it owns.
- Shared code lives in `packages/` (contracts, db, storage, messaging, http, auth, config, errors,
  logger).

## Consequences

- Workers scale with `docker compose up --scale worker=N` and the APIs stay small.
- One shared database keeps joins (for example jobs with video titles) simple, at the cost of
  looser isolation between services.
- Request and response shapes come from `@platform/contracts` zod schemas, used by the services,
  their Swagger docs and the frontend types.
