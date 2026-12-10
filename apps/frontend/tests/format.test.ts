import { describe, expect, it } from 'vitest';

import { formatBitrate, formatBytes, formatDuration } from '../src/lib/format';
import { overallProgress } from '../src/lib/video-status';

describe('format', () => {
  it('formats sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(25 * 1024 ** 2)).toBe('25 MB');
  });

  it('formats durations', () => {
    expect(formatDuration(null)).toBe('--:--');
    expect(formatDuration(8.4)).toBe('0:08');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('formats bitrates', () => {
    expect(formatBitrate(null)).toBe('—');
    expect(formatBitrate(800_000)).toBe('800 kbps');
    expect(formatBitrate(5_128_000)).toBe('5.1 Mbps');
  });
});

describe('overallProgress', () => {
  it('averages the job progress until the video is ready', () => {
    const jobs = [{ progress: 100 }, { progress: 50 }, { progress: 0 }, { progress: 0 }];

    expect(overallProgress({ status: 'PROCESSING', jobs } as never)).toBe(38);
    expect(overallProgress({ status: 'READY', jobs } as never)).toBe(100);
    expect(overallProgress({ status: 'QUEUED', jobs: [] } as never)).toBe(0);
  });
});
