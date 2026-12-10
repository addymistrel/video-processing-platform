import { NonRetryableJobError } from '@platform/messaging';
import { z } from 'zod';

const numericString = z.coerce.number().finite().nonnegative().optional().catch(undefined);

const streamSchema = z.object({
  codec_type: z.string().optional(),
  codec_name: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  duration: numericString,
});

const probeOutputSchema = z.object({
  streams: z.array(streamSchema).default([]),
  format: z
    .object({
      duration: numericString,
      bit_rate: numericString,
    })
    .default({}),
});

type ProbeStream = z.infer<typeof streamSchema>;

interface MediaInfo {
  readonly durationSeconds: number | null;
  readonly width: number;
  readonly height: number;
  readonly videoCodec: string | null;
  readonly audioCodec: string | null;
  readonly bitrate: number | null;
}

function parseJson(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    throw new NonRetryableJobError('ffprobe returned invalid JSON');
  }
}

function findStream(streams: readonly ProbeStream[], type: string): ProbeStream | undefined {
  return streams.find((stream) => stream.codec_type === type);
}

function parseProbeOutput(stdout: string): MediaInfo {
  const parsed = probeOutputSchema.safeParse(parseJson(stdout));

  if (!parsed.success) {
    throw new NonRetryableJobError('ffprobe output has an unexpected shape');
  }

  const { streams, format } = parsed.data;
  const video = findStream(streams, 'video');

  if (!video?.width || !video.height) {
    throw new NonRetryableJobError('File has no video stream');
  }

  return {
    durationSeconds: positiveOrNull(format.duration ?? video.duration),
    width: video.width,
    height: video.height,
    videoCodec: video.codec_name ?? null,
    audioCodec: findStream(streams, 'audio')?.codec_name ?? null,
    bitrate: roundedOrNull(format.bit_rate),
  };
}

function positiveOrNull(value: number | undefined): number | null {
  return value && value > 0 ? value : null;
}

function roundedOrNull(value: number | undefined): number | null {
  return value ? Math.round(value) : null;
}

export { parseProbeOutput };

export type { MediaInfo };
