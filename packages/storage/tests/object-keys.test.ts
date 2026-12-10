import { describe, expect, it } from 'vitest';

import {
  hlsPrefix,
  masterPlaylistKey,
  originalObjectKey,
  renditionFileKey,
  renditionPlaylistKey,
  sanitizeFilename,
  thumbnailObjectKey,
} from '../src/index.js';

const VIDEO_ID = '3f6b1c1e-2c1d-4b7e-9d53-5d1f0a6c9a10';

describe('sanitizeFilename', () => {
  it('replaces unsafe characters and path separators', () => {
    expect(sanitizeFilename('../my video (final).mp4')).toBe('my-video-final-.mp4');
  });

  it('falls back to a default name when nothing usable remains', () => {
    expect(sanitizeFilename('***')).toBe('video');
  });

  it('limits the length', () => {
    expect(sanitizeFilename(`${'a'.repeat(300)}.mp4`).length).toBeLessThanOrEqual(120);
  });
});

describe('object keys', () => {
  it('namespaces every object by video id', () => {
    expect(originalObjectKey(VIDEO_ID, 'demo.mp4')).toBe(`${VIDEO_ID}/demo.mp4`);
    expect(thumbnailObjectKey(VIDEO_ID)).toBe(`${VIDEO_ID}/thumbnail.jpg`);
    expect(hlsPrefix(VIDEO_ID)).toBe(`${VIDEO_ID}/hls`);
    expect(renditionFileKey(VIDEO_ID, '480p')).toBe(`${VIDEO_ID}/renditions/480p.mp4`);
  });

  it('lays out the HLS playlists per rendition', () => {
    expect(masterPlaylistKey(VIDEO_ID)).toBe(`${VIDEO_ID}/hls/master.m3u8`);
    expect(renditionPlaylistKey(VIDEO_ID, '720p')).toBe(`${VIDEO_ID}/hls/720p/index.m3u8`);
  });
});
