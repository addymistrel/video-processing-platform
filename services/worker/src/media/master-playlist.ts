import type { Rendition } from '@platform/contracts';

interface PlaylistVariant {
  readonly rendition: Rendition;
  readonly width: number;
  readonly height: number;
  readonly bandwidth: number;
  readonly playlistPath: string;
}

function buildMasterPlaylist(variants: readonly PlaylistVariant[]): string {
  const ordered = [...variants].sort((a, b) => b.bandwidth - a.bandwidth);
  const entries = ordered.flatMap((variant) => [
    `#EXT-X-STREAM-INF:BANDWIDTH=${variant.bandwidth},RESOLUTION=${variant.width}x${variant.height},NAME="${variant.rendition}"`,
    variant.playlistPath,
  ]);

  return ['#EXTM3U', '#EXT-X-VERSION:3', ...entries, ''].join('\n');
}

export { buildMasterPlaylist };

export type { PlaylistVariant };
