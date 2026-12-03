import type { VideoSummary } from '@platform/contracts';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '../../components/status-badge';
import { formatBytes, formatDate, formatDuration, plural } from '../../lib/format';

function Thumbnail({ video }: { readonly video: VideoSummary }): ReactElement {
  return (
    <div className="relative aspect-video overflow-hidden rounded-t-xl bg-slate-800">
      {video.thumbnailUrl ? (
        <img
          src={video.thumbnailUrl}
          alt=""
          loading="lazy"
          className="size-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-xs text-slate-400">
          {video.status === 'FAILED' ? 'Processing failed' : 'Preparing preview…'}
        </div>
      )}
      {video.durationSeconds ? (
        <span className="absolute right-2 bottom-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">
          {formatDuration(video.durationSeconds)}
        </span>
      ) : null}
      {video.status === 'READY' ? null : (
        <span className="absolute top-2 left-2">
          <StatusBadge status={video.status} />
        </span>
      )}
    </div>
  );
}

function VideoCard({ video }: { readonly video: VideoSummary }): ReactElement {
  return (
    <Link to={`/videos/${video.id}`} className="card group block transition hover:shadow-md">
      <Thumbnail video={video} />
      <div className="space-y-1 p-3">
        <h3 className="truncate text-sm font-semibold text-slate-900" title={video.title}>
          {video.title}
        </h3>
        <p className="text-xs text-slate-500">
          {[
            video.height ? `${video.height}p` : null,
            formatBytes(video.sizeBytes),
            plural(video.viewCount, 'view'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p className="text-xs text-slate-400">{formatDate(video.createdAt)}</p>
      </div>
    </Link>
  );
}

export { VideoCard };
