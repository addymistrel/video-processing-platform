# Dead jobs

A job is `DEAD` when a step failed `RABBITMQ_MAX_ATTEMPTS` times, or once for errors that cannot
succeed (unreadable file, missing original). Its video is `FAILED`.

## Find them

- Dashboard: http://localhost:8080/admin → **Dead jobs** tile, then filter the job table by
  **Dead**. The **Last error** column shows why.
- API: `GET /api/v1/jobs?status=DEAD` (admin token).
- RabbitMQ: queue `video.process.dlq` in the management UI.

## Decide

| Last error                     | Action                                                                |
| ------------------------------ | --------------------------------------------------------------------- |
| `Unreadable video file`        | The upload is not a valid video. Delete it.                           |
| `Original file is missing`     | The file is gone from storage. Delete the video.                      |
| Timeout, out of memory, killed | Fix capacity (see [scaling workers](scaling-workers.md)), then retry. |
| Storage or database errors     | Check `docker compose ps` and the service logs, then retry.           |

## Retry

Click **Retry** on the row (dashboard or video page), or call
`POST /api/v1/jobs/{id}/retries`. The job goes back to `PENDING`, the video to `QUEUED`, and the
pipeline continues from that step. A retry that cannot be queued leaves the job `DEAD`; check
that RabbitMQ is healthy.
