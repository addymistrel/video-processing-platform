# Scaling workers

Each worker container runs `RABBITMQ_PREFETCH` jobs at once (default 1). Transcoding uses all
the CPU it gets, so add containers rather than raising prefetch.

## When

The dashboard shows a growing **Queued** count, or **Avg processing** keeps rising while
**Running jobs** equals the number of workers.

## How

    docker compose up -d --scale worker=4 worker      # set the number of workers
    docker compose ps worker                          # check that they are healthy

The **Workers** tile on the dashboard shows how many are connected to RabbitMQ. It turns red at 0.

## Notes

- Workers are stateless; scaling down is safe. A job that was running goes back to the queue
  and runs again on another worker.
- Long videos may need a higher `WORKER_TRANSCODE_TIMEOUT_MS` or `WORKER_HLS_TIMEOUT_MS`.
- A faster `WORKER_X264_PRESET` (for example `superfast`) cuts transcode time at some cost to
  quality per bit.
