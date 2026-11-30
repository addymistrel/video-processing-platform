# Video Streaming & Media Processing Platform

Scalable video upload, transcoding and HLS streaming platform built as microservices.

## Stack

React, Node.js, TypeScript, RabbitMQ, Neon Postgres, Redis, MinIO, FFmpeg, Docker Compose.

## Setup

    pnpm install
    pnpm dev

## Structure

- `services/` backend microservices
- `packages/` shared libraries
- `apps/frontend/` React app
- `infra/` Docker, Nginx and Kubernetes files
- `docs/` diagrams and guidelines

## Running the infrastructure

    pnpm infra:up       # start rabbitmq, redis, storage and nginx
    pnpm infra:ps       # show container health
    pnpm infra:logs     # follow logs
    pnpm infra:down     # stop containers, keep data
    pnpm infra:reset    # stop and delete all data volumes

Copy `.env.example` to `.env` and fill in the passwords first.

## Database

Postgres runs on Neon and is accessed with Drizzle ORM (`packages/db`). Put the pooled Neon
connection string in `.env` as `DATABASE_URL`, then:

    pnpm --filter @platform/db db:generate   # generate SQL after editing src/schema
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

## API docs (Swagger)

Every service serves its OpenAPI document at `/openapi.json` and Swagger UI at `/docs`. The
document is generated from the same zod schemas that validate requests, so it cannot drift.

- Through nginx: http://localhost:8080/docs/auth/
- Directly (local dev, `pnpm --filter @platform/auth-service dev`): http://localhost:3000/docs

To try a protected endpoint: call `POST /api/v1/sessions`, copy `tokens.accessToken` from the
response, click **Authorize** and paste it.
