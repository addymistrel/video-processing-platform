import type { JobType } from '@platform/contracts';
import type { ProcessingJob, Video } from '@platform/db';
import { NonRetryableJobError } from '@platform/messaging';
import { describe, expect, it } from 'vitest';

import { parseProgressSeconds, segmentArgs, transcodeArgs } from '../src/media/ffmpeg-args.js';
import { buildMasterPlaylist } from '../src/media/master-playlist.js';
import { planRenditions } from '../src/media/rendition-ladder.js';
import type { RunnerContext } from './helpers.js';
import { createRunnerContext, jobMessage, MEDIA_INFO } from './helpers.js';

describe('rendition ladder', () => {
  it('keeps renditions at or below the source height', () => {
    expect(planRenditions(1920, 1080).map((plan) => plan.rendition)).toEqual([
      '1080p',
      '720p',
      '480p',
    ]);
    expect(planRenditions(1280, 720).map((plan) => plan.rendition)).toEqual(['720p', '480p']);
  });

  it('keeps the aspect ratio with even dimensions', () => {
    expect(planRenditions(1280, 720)[1]).toMatchObject({ width: 854, height: 480 });
    expect(planRenditions(1080, 1920)[2]).toMatchObject({ width: 270, height: 480 });
  });

  it('never upscales a small source', () => {
    expect(planRenditions(320, 240)).toEqual([
      expect.objectContaining({ rendition: '480p', width: 320, height: 240 }),
    ]);
  });
});

describe('ffmpeg arguments', () => {
  const plans = planRenditions(1280, 720);
  const outputs = plans.map((plan) => ({ plan, path: `/work/${plan.rendition}.mp4` }));

  it('decodes once and writes one output per rendition with aligned keyframes', () => {
    const args = transcodeArgs({ source: 'http://src', outputs, preset: 'veryfast' });

    expect(args.filter((arg) => arg === '-i')).toHaveLength(1);
    expect(args).toContain('/work/720p.mp4');
    expect(args).toContain('/work/480p.mp4');
    expect(args).toContain('scale=854:480');
    expect(args).toContain('expr:gte(t,n_forced*2)');
    expect(args.slice(args.indexOf('-progress'), args.indexOf('-progress') + 2)).toEqual([
      '-progress',
      'pipe:1',
    ]);
  });

  it('segments without re-encoding into a VOD playlist', () => {
    const args = segmentArgs('http://rendition', '/work/720p');

    expect(args).toEqual(expect.arrayContaining(['-c', 'copy', '-hls_playlist_type', 'vod']));
    expect(args.at(-1)?.replaceAll('\\', '/')).toBe('/work/720p/index.m3u8');
  });

  it('reads encoded time from progress lines', () => {
    expect(parseProgressSeconds('out_time_us=12500000')).toBe(12.5);
    expect(parseProgressSeconds('out_time_us=N/A')).toBeNull();
    expect(parseProgressSeconds('frame=10')).toBeNull();
  });
});

describe('master playlist', () => {
  it('lists variants from highest to lowest bandwidth', () => {
    const playlist = buildMasterPlaylist([
      {
        rendition: '480p',
        width: 854,
        height: 480,
        bandwidth: 1_528_000,
        playlistPath: '480p/index.m3u8',
      },
      {
        rendition: '720p',
        width: 1280,
        height: 720,
        bandwidth: 2_928_000,
        playlistPath: '720p/index.m3u8',
      },
    ]);

    expect(playlist.split('\n')).toEqual([
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXT-X-STREAM-INF:BANDWIDTH=2928000,RESOLUTION=1280x720,NAME="720p"',
      '720p/index.m3u8',
      '#EXT-X-STREAM-INF:BANDWIDTH=1528000,RESOLUTION=854x480,NAME="480p"',
      '480p/index.m3u8',
      '',
    ]);
  });
});

interface ProbedVideo {
  readonly video: Video;
  readonly seeded: Record<JobType, ProcessingJob>;
}

function probedSetup(): RunnerContext & ProbedVideo {
  const context = createRunnerContext();
  const video = context.videos.add(MEDIA_INFO);

  return { ...context, video, seeded: context.jobs.seed(video.id) };
}

describe('transcode and HLS steps', () => {
  it('stores each rendition, records it and queues the HLS job', async () => {
    const { runner, uploads, renditions, jobs, published, video, seeded } = probedSetup();

    await runner.handle(jobMessage(seeded.TRANSCODE, video));

    expect(uploads.get(`processed/${video.id}/renditions/720p.mp4`)).toBe('video/mp4:720p');
    expect(uploads.get(`processed/${video.id}/renditions/480p.mp4`)).toBe('video/mp4:480p');
    expect(await renditions.listByVideo(video.id)).toEqual([
      expect.objectContaining({ rendition: '720p', width: 1280, height: 720, sizeBytes: 4 }),
      expect.objectContaining({ rendition: '480p', width: 854, height: 480, sizeBytes: 4 }),
    ]);
    expect(jobs.progress).toEqual([45, 90]);
    expect(published.map((step) => step.jobType)).toEqual(['HLS']);
  });

  it('segments every rendition, writes the master playlist and marks the video READY', async () => {
    const context = probedSetup();
    const { runner, uploads, videos, deletedPrefixes, tools, video, seeded } = context;

    await runner.handle(jobMessage(seeded.TRANSCODE, video));
    await runner.handle(jobMessage(seeded.HLS, video));

    expect(deletedPrefixes).toEqual([`processed/${video.id}/hls/`]);
    expect(tools.sources).toContain(`http://storage/processed/${video.id}/renditions/480p.mp4`);
    expect(uploads.get(`processed/${video.id}/hls/720p/index.m3u8`)).toBe(
      'application/vnd.apple.mpegurl:#EXTM3U',
    );
    expect(uploads.get(`processed/${video.id}/hls/480p/segment-0000.ts`)).toBe('video/mp2t:ts');
    expect(uploads.get(`processed/${video.id}/hls/master.m3u8`)).toContain('720p/index.m3u8');
    expect(videos.rows.get(video.id)).toMatchObject({
      status: 'READY',
      masterPlaylistKey: `${video.id}/hls/master.m3u8`,
    });
  });

  it('refuses to transcode a video that was never probed', async () => {
    const context = createRunnerContext();
    const video = context.videos.add();
    const seeded = context.jobs.seed(video.id);

    await expect(context.runner.handle(jobMessage(seeded.TRANSCODE, video))).rejects.toBeInstanceOf(
      NonRetryableJobError,
    );
  });

  it('refuses to build HLS before renditions exist', async () => {
    const { runner, video, seeded } = probedSetup();

    await expect(runner.handle(jobMessage(seeded.HLS, video))).rejects.toBeInstanceOf(
      NonRetryableJobError,
    );
  });
});
