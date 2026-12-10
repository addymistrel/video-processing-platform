# Video Streaming & Media Processing Platform

Scalable video upload, transcoding and HLS streaming platform built as microservices.

## Stack

React, Node.js, TypeScript, RabbitMQ, Neon Postgres, Redis, MinIO, FFmpeg, Docker Compose.

## Quick start

Needs Docker, Node.js 26, pnpm 12 and a Neon Postgres database.

    pnpm install
    cp .env.example .env                                     # fill in passwords and DATABASE_URL
    pnpm --filter @platform/auth-service keys:generate       # paste the key into .env
    pnpm --filter @platform/db build && pnpm --filter @platform/db db:migrate
    docker compose up -d --build --scale worker=4

Open http://localhost:8080, register, and upload a video. Log in with `ADMIN_EMAIL` /
`ADMIN_PASSWORD` to see the admin dashboard at http://localhost:8080/admin.

## Architecture

![Architecture](docs/diagrams/video-platform-architecture.png)

nginx on port 8080 is the only public entry point. It serves the React app, routes `/api/v1/*` to
the services, and serves thumbnails, HLS streams and signed downloads straight from object
storage.

| Service          | Owns                                                     | Docs               |
| ---------------- | -------------------------------------------------------- | ------------------ |
| `auth-service`   | users, sessions, JWT access and refresh tokens, JWKS     | `/docs/auth/`      |
| `upload-service` | multi-file uploads to storage, job creation, publishing  | `/docs/upload/`    |
| `video-service`  | library, details, rename, delete, downloads, stats       | `/docs/video/`     |
| `job-service`    | job list, dead job retry, job and queue stats            | `/docs/job/`       |
| `worker`         | FFprobe, thumbnail, transcode, HLS (scale with replicas) | none (no HTTP API) |
| `frontend`       | React app (static files)                                 | none               |

A video moves through these steps:

1. The browser uploads the files to `upload-service`, which streams them to the `originals` bucket
   and publishes a `PROBE` job to RabbitMQ.
2. A worker takes the job, runs it, saves progress in Postgres, and publishes the next step
   (`THUMBNAIL` → `TRANSCODE` → `HLS`).
3. Failed steps wait in a retry queue; after the last attempt they go to the dead-letter queue and
   can be retried from the dashboard.
4. The browser polls `video-service` for progress and plays `master.m3u8` through nginx with hls.js.

Design decisions are recorded in [`docs/adr`](docs/adr) and operating steps in
[`docs/runbooks`](docs/runbooks).

## Local development

    pnpm dev        # every service and the frontend with hot reload
    pnpm build      # build all packages
    pnpm lint       # eslint (max 300 lines per file, 30 per function, complexity 10)
    pnpm test       # unit and API tests (vitest)

## Structure

- `services/` backend microservices
- `packages/` shared libraries
- `apps/frontend/` React app
- `infra/` Dockerfiles and nginx, RabbitMQ, Redis and storage config
- `docs/` architecture diagram, ADRs and runbooks

## Running the infrastructure

    pnpm infra:up       # start every container
    pnpm infra:ps       # show container health
    pnpm infra:logs     # follow logs
    pnpm infra:down     # stop containers, keep data
    pnpm infra:reset    # stop and delete all data volumes

Copy `.env.example` to `.env` and fill in the passwords first.

## Database

Postgres runs on Neon and is accessed with Drizzle ORM (`packages/db`). Put the pooled Neon
connection string in `.env` as `DATABASE_URL`, then:

    pnpm --filter @platform/db db:generate --name=add_video_owner   # name migrations by what they do
    pnpm --filter @platform/db build
    pnpm --filter @platform/db db:migrate    # apply migrations to Neon

## Shared infrastructure packages

- `packages/storage`: S3 client for RustFS/MinIO with multipart upload, presigned URLs, streaming
  file upload/download and object key helpers.
- `packages/messaging`: RabbitMQ topology, job publisher, consumer with retries and a dead-letter
  queue (`video.process`, `video.process.retry`, `video.process.dlq`), and dead-letter requeue.

Integration tests run only when the infra is up. Set `RABBITMQ_TEST_URL` and
`S3_TEST_ENDPOINT`/`S3_TEST_ACCESS_KEY`/`S3_TEST_SECRET_KEY` (use `localhost` ports) before `pnpm test`.

## Auth

`services/auth-service` registers users, logs them in and issues RS256 JWT access tokens plus
rotating refresh tokens. Other services verify tokens with `@platform/auth` using the public
keys at `GET /.well-known/jwks.json` (internal network only). Roles are `user` and `admin`;
set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to create the admin on start-up.

| Method | Route                      | Purpose                                 |
| ------ | -------------------------- | --------------------------------------- |
| POST   | `/api/v1/users`            | Register                                |
| GET    | `/api/v1/users/me`         | Current user                            |
| POST   | `/api/v1/sessions`         | Log in (returns user and tokens)        |
| DELETE | `/api/v1/sessions/current` | Log out (revokes the refresh token)     |
| POST   | `/api/v1/tokens`           | Exchange a refresh token for a new pair |

    pnpm --filter @platform/auth-service keys:generate   # prints AUTH_JWT_PRIVATE_KEY for .env
    docker compose up -d --build auth-service

## Uploads

`services/upload-service` accepts several videos in one request and moves them to object
storage in the background:

1. `POST /api/v1/uploads` (authenticated, `multipart/form-data`, field `files`) takes up to
   `UPLOAD_MAX_FILES` videos (default 10), each at most `UPLOAD_MAX_BYTES` (default 10 GiB). The
   files are streamed to a temp folder, a video record is created for each, and the request
   returns `202` with status `UPLOADING`.
2. An elastic worker pool moves each file to the originals bucket. Files up to
   `UPLOAD_CHUNK_THRESHOLD_BYTES` (default 64 MiB) go up in one request; larger files are split
   into `UPLOAD_PART_SIZE_BYTES` chunks (default 16 MiB) sent as an S3 multipart upload.
3. Once stored, the service creates the processing jobs, publishes the first one (`PROBE`) to
   RabbitMQ and sets the status to `QUEUED` (or `FAILED`). The temp file is deleted either way.

The pool always runs `UPLOAD_WORKERS_MIN` workers (default 2). When all are busy and more chunks
are waiting it adds workers up to `UPLOAD_WORKERS_MAX` (default 8); extra workers stop after
`UPLOAD_WORKER_IDLE_MS` without work. The limit is shared by every upload in the service.

| Method | Route                  | Purpose                              |
| ------ | ---------------------- | ------------------------------------ |
| POST   | `/api/v1/uploads`      | Upload one or more videos            |
| GET    | `/api/v1/uploads/{id}` | Status of an upload (owner or admin) |

Swagger UI with a multi-file picker: http://localhost:8080/docs/upload/

## Processing worker

`services/worker` consumes `video.process` and runs one pipeline step per message, in order:

| Step        | What it does                                                               |
| ----------- | -------------------------------------------------------------------------- |
| `PROBE`     | FFprobe reads duration, resolution, codecs and bitrate into the video row  |
| `THUMBNAIL` | FFmpeg grabs a frame 10% in (max 10 s), scales it and stores it in storage |
| `TRANSCODE` | One FFmpeg pass encodes H.264/AAC MP4s for 1080p, 720p and 480p            |
| `HLS`       | Cuts each MP4 into 6 s segments (no re-encode) and writes `master.m3u8`    |

When a step succeeds the worker publishes the next one; after the last step the video is `READY`.
FFmpeg reads its inputs through presigned URLs, so files are never downloaded in full.

**Renditions:** only sizes at or below the source height are made (no upscaling; a source under
480p gets one rendition at its own size). Aspect ratio is kept, keyframes are forced every 2 s so
segments cut cleanly, and the x264 preset is `WORKER_X264_PRESET` (default `veryfast`).

| Rendition | Video bitrate | Audio    |
| --------- | ------------- | -------- |
| 1080p     | 5000 kbps     | 128 kbps |
| 720p      | 2800 kbps     | 128 kbps |
| 480p      | 1400 kbps     | 128 kbps |

Outputs in the `processed` bucket:

    <videoId>/renditions/<rendition>.mp4          # MP4 per rendition
    <videoId>/hls/master.m3u8                     # adaptive playlist
    <videoId>/hls/<rendition>/index.m3u8          # VOD playlist per rendition
    <videoId>/hls/<rendition>/segment-0000.ts     # 6 s segments

**Playback:** nginx serves the HLS files at `http://localhost:8080/streams/<videoId>/master.m3u8`
(open it in VLC, Safari or any hls.js player). Only `*/hls/*` in `processed` is readable without
credentials; originals and rendition MP4s stay private.

- **Status:** the video goes `QUEUED` → `PROCESSING` → `READY`; each job goes `PENDING` →
  `RUNNING` → `SUCCEEDED` with `progress` 0–100 in `processing_jobs`.
- **Retries:** a failed step is retried `RABBITMQ_MAX_ATTEMPTS` times (default 3) after
  `RABBITMQ_RETRY_DELAY_MS`; the job is `FAILED` while it waits. Unreadable files and missing
  originals skip the retries. When retries run out the message goes to `video.process.dlq`, the
  job is `DEAD` and the video `FAILED`.
- **Idempotent:** a redelivered message for a step that already succeeded is skipped, and steps
  overwrite the same output keys, so repeating one is safe.
- **Scaling:** each container handles `RABBITMQ_PREFETCH` jobs at once (default 1); add containers
  for more throughput:

      docker compose up -d --build --scale worker=4 worker

## Videos

`services/video-service` serves the gallery, video details, downloads, deletion and admin totals.
Users see only their own videos; admins see all of them.

| Method | Route                           | Purpose                                                                            |
| ------ | ------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/api/v1/videos`                | Gallery: search, filters, sorting and pages                                        |
| GET    | `/api/v1/videos/{id}`           | Metadata, renditions and progress of every job                                     |
| PATCH  | `/api/v1/videos/{id}`           | Rename (`{ "title": "..." }`)                                                      |
| DELETE | `/api/v1/videos/{id}`           | Delete the record and every file (`409` while busy)                                |
| POST   | `/api/v1/videos/{id}/views`     | Count a view of a ready video                                                      |
| POST   | `/api/v1/videos/{id}/downloads` | Signed link to the original or a rendition (`{ "rendition": "720p" }`)             |
| GET    | `/api/v1/video-stats`           | Admin totals: counts by status, storage, views, downloads, average processing time |

**Gallery query:** `q` (title search), `status`, `minHeight`/`maxHeight` (for example
`minHeight=720` for 720p and up), `minDuration`/`maxDuration` (seconds), `createdFrom`/`createdTo`
(ISO dates), `sort` (`createdAt`, `title`, `durationSeconds`, `sizeBytes`, `viewCount`), `order`
(`asc`/`desc`), `page` and `limit` (max 100). Admins can add `ownerId`.

**Files through nginx:**

- Thumbnails: `/thumbnails/<videoId>.jpg` (public, cached 5 minutes).
- Streams: `/streams/<videoId>/master.m3u8` (see Processing worker).
- Downloads: the signed link points at nginx (`PUBLIC_BASE_URL`, default
  `http://localhost:8080`) and works for `VIDEO_DOWNLOAD_URL_TTL_SECONDS` (default 900). Links
  without a valid signature return `404`.

A video can be deleted once it is `QUEUED`, `READY` or `FAILED`; files are removed from every
bucket first, then the record (jobs and renditions go with it).

Swagger UI: http://localhost:8080/docs/video/

## Jobs

`services/job-service` shows processing jobs and retries the ones that died.

| Method | Route                       | Who            | Purpose                                            |
| ------ | --------------------------- | -------------- | -------------------------------------------------- |
| GET    | `/api/v1/jobs`              | admin          | List jobs; filter by `status`, `type`, `videoId`   |
| GET    | `/api/v1/jobs/{id}`         | owner or admin | One job with progress, attempts and last error     |
| POST   | `/api/v1/jobs/{id}/retries` | owner or admin | Retry a `DEAD` job                                 |
| GET    | `/api/v1/job-stats`         | admin          | Jobs by status, average time per step, queue depth |

**Retry:** only `DEAD` jobs can be retried (`FAILED` ones are already waiting in the retry queue).
The job is set back to `PENDING` and the video to `QUEUED`, then its message is moved from
`video.process.dlq` back to `video.process`. If the dead letter is gone, a new message is
published instead. The worker continues the pipeline from that step, so earlier steps are not
repeated. If queueing fails the job goes back to `DEAD`.

**Queue stats** come straight from RabbitMQ: messages waiting, waiting to retry, dead-lettered, and
the number of connected workers.

Swagger UI: http://localhost:8080/docs/job/

## Frontend

`apps/frontend` is a React 19 + TypeScript + Tailwind CSS 4 app built with Vite. It is served
by nginx at http://localhost:8080 (`docker compose up -d --build frontend`).

- **Accounts:** register, log in and log out. The access token is kept in memory and refreshed
  automatically; the refresh token is kept in local storage so a reload stays signed in.
- **HTTP:** all calls go through one axios client (`src/api/http-client.ts`) that adds the token,
  retries once after a refresh, and turns error bodies into `ApiError`. A new GET for the same
  resource aborts the one still in flight (so fast filter changes never show stale results);
  writes are never aborted automatically. A refresh that fails because the server is down keeps
  the session instead of logging you out.
- **Upload:** drag and drop (or pick) several videos. Up to 3 upload at once with a progress bar
  each; non-video files are rejected before upload. Each row then follows processing until the
  video is ready.
- **Library:** thumbnails, title search, filters for status, resolution, length and upload date,
  sorting and pages. Filters live in the URL, so a filtered view can be bookmarked. The list
  refreshes itself while videos are processing.
- **Video page:** adaptive HLS player (hls.js, native HLS on Safari) with a quality picker,
  metadata and renditions, progress of each processing step with **Retry** for dead steps,
  rename, download of the original or any rendition, and delete.
- **Admin dashboard** (`/admin`, admins only): totals for videos, storage, length, views,
  downloads and average processing time; videos by status (each links to the filtered library);
  running, queued, retrying and dead jobs with RabbitMQ queue depth and connected workers; average
  time per step; and a job table filtered by status and step with **Retry** for dead jobs.
  Refreshes every 10 s.

Local development with hot reload (the API calls go through the running nginx gateway):

    pnpm --filter @platform/frontend dev    # http://localhost:5173

## API docs (Swagger)

Every service serves its OpenAPI document at `/openapi.json` and Swagger UI at `/docs`. The
document is generated from the same zod schemas that validate requests, so it cannot drift.

- Through nginx: http://localhost:8080/docs/auth/
- Directly (local dev, `pnpm --filter @platform/auth-service dev`): http://localhost:3000/docs

To try a protected endpoint: call `POST /api/v1/sessions`, copy `tokens.accessToken` from the
response, click **Authorize** and paste it.
