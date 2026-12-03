import type { VideoDetails } from '@platform/contracts';
import type { ReactElement } from 'react';

import { formatBitrate, formatBytes, formatDate, formatDuration } from '../../lib/format';

function detailRows(video: VideoDetails): [string, string][] {
  return [
    ['Duration', formatDuration(video.durationSeconds)],
    ['Resolution', video.width && video.height ? `${video.width} × ${video.height}` : '—'],
    ['Video codec', video.videoCodec ?? '—'],
    ['Audio codec', video.audioCodec ?? '—'],
    ['Bitrate', formatBitrate(video.bitrate)],
    ['File size', formatBytes(video.sizeBytes)],
    ['Original file', video.originalFilename],
    ['Uploaded', formatDate(video.createdAt)],
    ['Processed', formatDate(video.processedAt)],
    ['Views', String(video.viewCount)],
    ['Downloads', String(video.downloadCount)],
  ];
}

function VideoDetailsPanel({ video }: { readonly video: VideoDetails }): ReactElement {
  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold text-slate-900">Details</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {detailRows(video).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-500">{label}</dt>
            <dd className="truncate text-right font-medium text-slate-800" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <RenditionList renditions={video.renditions} />
    </section>
  );
}

function RenditionList({
  renditions,
}: {
  readonly renditions: VideoDetails['renditions'];
}): ReactElement | null {
  if (renditions.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
        Renditions
      </h3>
      <ul className="space-y-1 text-sm">
        {renditions.map((item) => (
          <li key={item.rendition} className="flex justify-between">
            <span className="font-medium">{item.rendition}</span>
            <span className="text-slate-500">
              {item.width}×{item.height} · {formatBitrate(item.bitrate)} ·{' '}
              {formatBytes(item.sizeBytes)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { VideoDetailsPanel };
