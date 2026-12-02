import { NonRetryableJobError } from '@platform/messaging';
import { describe, expect, it } from 'vitest';

import { captureFrameArgs, thumbnailOffset } from '../src/media/media-tools.js';
import { parseProbeOutput } from '../src/media/probe-output.js';
import { ProcessError, runProcess } from '../src/media/run-process.js';

const PROBE_OUTPUT = JSON.stringify({
  streams: [
    { codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 },
    { codec_type: 'audio', codec_name: 'aac' },
  ],
  format: { duration: '12.480000', bit_rate: '4500123.4' },
});

describe('parseProbeOutput', () => {
  it('reads duration, size, codecs and bitrate', () => {
    expect(parseProbeOutput(PROBE_OUTPUT)).toEqual({
      durationSeconds: 12.48,
      width: 1920,
      height: 1080,
      videoCodec: 'h264',
      audioCodec: 'aac',
      bitrate: 4_500_123,
    });
  });

  it('allows a video without audio or a known duration', () => {
    const output = JSON.stringify({
      streams: [{ codec_type: 'video', codec_name: 'vp9', width: 640, height: 360 }],
      format: { duration: 'N/A' },
    });

    expect(parseProbeOutput(output)).toMatchObject({
      durationSeconds: null,
      audioCodec: null,
      bitrate: null,
    });
  });

  it('rejects files without a video stream as non-retryable', () => {
    const audioOnly = JSON.stringify({ streams: [{ codec_type: 'audio', codec_name: 'mp3' }] });

    expect(() => parseProbeOutput(audioOnly)).toThrow(NonRetryableJobError);
    expect(() => parseProbeOutput('not json')).toThrow(NonRetryableJobError);
  });
});

describe('thumbnails', () => {
  it('captures 10% into the video, at most 10 seconds in', () => {
    expect(thumbnailOffset(null)).toBe(0);
    expect(thumbnailOffset(30)).toBe(3);
    expect(thumbnailOffset(3600)).toBe(10);
  });

  it('builds a seek-before-input ffmpeg command scaled to the width', () => {
    const args = captureFrameArgs({
      source: 'http://storage/v.mp4',
      atSeconds: 2.5,
      width: 640,
      outputPath: '/tmp/t.jpg',
    });

    expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'));
    expect(args).toContain('scale=640:-2');
    expect(args.at(-1)).toBe('/tmp/t.jpg');
  });
});

describe('runProcess', () => {
  const node = process.execPath;

  it('returns stdout of a successful command', async () => {
    const result = await runProcess({
      command: node,
      args: ['-e', 'process.stdout.write("ok")'],
      timeoutMs: 5000,
    });

    expect(result.stdout).toBe('ok');
  });

  it('rejects with stderr when the command fails', async () => {
    const run = runProcess({
      command: node,
      args: ['-e', 'process.stderr.write("boom"); process.exit(3)'],
      timeoutMs: 5000,
    });

    await expect(run).rejects.toThrow('exited with code 3: boom');
    await expect(run).rejects.toMatchObject({ stderr: 'boom' });
  });

  it('redacts secrets such as presigned URLs from the error', async () => {
    const url = 'http://storage/v.mp4?X-Amz-Signature=abc';
    const run = runProcess({
      command: node,
      args: ['-e', `process.stderr.write("${url}: Invalid data"); process.exit(1)`],
      timeoutMs: 5000,
      redact: [url],
    });

    await expect(run).rejects.toMatchObject({ stderr: '<redacted>: Invalid data' });
    await expect(run).rejects.toThrow('exited with code 1: <redacted>: Invalid data');
  });

  it('kills a command that runs past the timeout', async () => {
    const run = runProcess({
      command: node,
      args: ['-e', 'setTimeout(() => {}, 10000)'],
      timeoutMs: 200,
    });

    await expect(run).rejects.toThrow('timed out');
  });

  it('rejects when the command does not exist', async () => {
    await expect(
      runProcess({ command: 'definitely-not-ffmpeg', args: [], timeoutMs: 1000 }),
    ).rejects.toBeInstanceOf(ProcessError);
  });
});
