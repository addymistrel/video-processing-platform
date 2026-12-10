# 3. Three MP4 renditions packaged as HLS

**Status:** accepted

## Context

Videos must play smoothly on slow and fast connections, and users must be able to download a
processed copy.

## Decision

- One FFmpeg pass encodes H.264/AAC MP4s at 1080p, 720p and 480p (no upscaling), with a keyframe
  every 2 s.
- The HLS step cuts each MP4 into 6 s segments without re-encoding and writes a master playlist.
- The MP4s stay in storage as downloadable renditions.
- The frontend plays the master playlist with hls.js (native HLS on Safari) and lets the user pick
  a quality or leave it on Auto.

## Consequences

- Video is encoded once; packaging HLS is fast and cheap.
- Fixed keyframes make segment boundaries line up across renditions, so quality switches are
  seamless.
- Storage holds both MP4s and segments (about twice the processed size).
