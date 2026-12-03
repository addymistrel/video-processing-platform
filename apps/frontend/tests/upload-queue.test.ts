import { describe, expect, it } from 'vitest';

import type { UploadItem } from '../src/lib/upload-queue';
import { createItems, nextToStart, rejectionReason, uploadReducer } from '../src/lib/upload-queue';

function video(name: string, size = 100, type = 'video/mp4'): File {
  return new File([new Uint8Array(size)], name, { type });
}

let counter = 0;
const key = (): string => `k${(counter += 1)}`;

describe('rejectionReason', () => {
  it('accepts videos by type or extension and rejects the rest', () => {
    expect(rejectionReason(video('a.mp4'))).toBeNull();
    expect(rejectionReason(video('clip.MKV', 10, ''))).toBeNull();
    expect(rejectionReason(video('notes.txt', 10, 'text/plain'))).toBe('Not a video file');
    expect(rejectionReason(video('empty.mp4', 0))).toBe('The file is empty');
  });
});

describe('upload queue', () => {
  it('marks rejected files as failed straight away', () => {
    const items = createItems([video('a.mp4'), video('b.txt', 5, 'text/plain')], key);

    expect(items.map((item) => item.phase)).toEqual(['waiting', 'failed']);
  });

  it('starts at most the parallel limit', () => {
    const items = createItems(
      ['1', '2', '3', '4'].map((n) => video(`${n}.mp4`)),
      key,
    );
    const started = uploadReducer(items, { type: 'start', key: items[0]!.key });

    expect(nextToStart(items, 3)).toHaveLength(3);
    expect(nextToStart(started, 3).map((item) => item.file.name)).toEqual(['2.mp4', '3.mp4']);
  });

  it('moves an item through upload, processing and ready', () => {
    let items: readonly UploadItem[] = createItems([video('a.mp4')], key);
    const itemKey = items[0]!.key;

    items = uploadReducer(items, { type: 'start', key: itemKey });
    items = uploadReducer(items, { type: 'progress', key: itemKey, progress: 40 });
    expect(items[0]).toMatchObject({ phase: 'uploading', progress: 40 });

    items = uploadReducer(items, { type: 'uploaded', key: itemKey, videoId: 'v1' });
    expect(items[0]).toMatchObject({ phase: 'processing', videoId: 'v1' });

    items = uploadReducer(items, {
      type: 'settled',
      key: itemKey,
      ready: false,
      error: 'bad file',
    });
    expect(items[0]).toMatchObject({ phase: 'failed', error: 'bad file' });

    expect(uploadReducer(items, { type: 'remove', key: itemKey })).toEqual([]);
  });
});
