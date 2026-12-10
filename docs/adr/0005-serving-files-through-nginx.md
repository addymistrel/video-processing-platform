# 5. Serve media from object storage through nginx

**Status:** accepted

## Context

Streams, thumbnails and downloads are large and frequent. Passing them through a Node.js service
wastes CPU, and object storage should not be exposed on its own port.

## Decision

- nginx proxies storage directly: `/streams/<id>/...` (HLS) and `/thumbnails/<id>.jpg` are public
  read-only paths; bucket policies allow only those objects.
- Originals and rendition MP4s are private. `video-service` returns a presigned URL signed for the
  nginx host (`PUBLIC_BASE_URL`), valid for `VIDEO_DOWNLOAD_URL_TTL_SECONDS` (default 15 minutes).
  nginx rejects storage requests without a signature with `404`.
- Uploads stream through nginx without buffering or a size limit, and `upload-service` sends them
  to storage in parts.

## Consequences

- No service touches media bytes on playback or download.
- Anyone with a stream link can watch that video; download links expire.
