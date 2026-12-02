import type { Rendition } from '@platform/contracts';

const AUDIO_BITRATE_KBPS = 128;

interface LadderRung {
  readonly rendition: Rendition;
  readonly height: number;
  readonly videoBitrateKbps: number;
}

interface RenditionPlan {
  readonly rendition: Rendition;
  readonly width: number;
  readonly height: number;
  readonly videoBitrateKbps: number;
  readonly bandwidth: number;
}

const LADDER: readonly LadderRung[] = [
  { rendition: '1080p', height: 1080, videoBitrateKbps: 5000 },
  { rendition: '720p', height: 720, videoBitrateKbps: 2800 },
  { rendition: '480p', height: 480, videoBitrateKbps: 1400 },
];

function toEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

function toPlan(rung: LadderRung, sourceWidth: number, sourceHeight: number): RenditionPlan {
  const height = toEven(Math.min(rung.height, sourceHeight));
  const width = toEven((sourceWidth * height) / sourceHeight);

  return {
    rendition: rung.rendition,
    width,
    height,
    videoBitrateKbps: rung.videoBitrateKbps,
    bandwidth: (rung.videoBitrateKbps + AUDIO_BITRATE_KBPS) * 1000,
  };
}

function planRenditions(sourceWidth: number, sourceHeight: number): RenditionPlan[] {
  const fitting = LADDER.filter((rung) => rung.height <= sourceHeight);
  const rungs = fitting.length > 0 ? fitting : LADDER.slice(-1);

  return rungs.map((rung) => toPlan(rung, sourceWidth, sourceHeight));
}

export { AUDIO_BITRATE_KBPS, planRenditions };

export type { RenditionPlan };
