import type { JobStats, VideoStats } from '@platform/contracts';
import type { ReactElement } from 'react';

import { storageUsed, summarizeJobs, videosInFlight } from '../../lib/dashboard';
import { formatBytes, formatCount, formatDuration, formatElapsed, plural } from '../../lib/format';
import type { StatTileProps } from './stat-tile';
import { StatTile } from './stat-tile';

function videoTiles(stats: VideoStats): StatTileProps[] {
  return [
    {
      label: 'Videos',
      value: formatCount(stats.totalVideos),
      hint: `${plural(videosInFlight(stats), 'upload')} in progress`,
    },
    {
      label: 'Storage used',
      value: formatBytes(storageUsed(stats)),
      hint: `${formatBytes(stats.originalBytes)} originals · ${formatBytes(stats.renditionBytes)} renditions`,
    },
    { label: 'Total length', value: formatDuration(stats.totalDurationSeconds) },
    { label: 'Views', value: formatCount(stats.totalViews) },
    { label: 'Downloads', value: formatCount(stats.totalDownloads) },
    {
      label: 'Avg processing',
      value: formatElapsed(stats.averageProcessingSeconds),
      hint: 'Processing start to ready',
    },
  ];
}

function jobTiles(stats: JobStats): StatTileProps[] {
  const jobs = summarizeJobs(stats);
  const { queue } = stats;

  return [
    { label: 'Running jobs', value: formatCount(jobs.running) },
    { label: 'Queued', value: formatCount(queue.pending), hint: 'Messages waiting for a worker' },
    {
      label: 'Retrying',
      value: formatCount(jobs.retrying),
      hint: `${formatCount(queue.retrying)} in the retry queue`,
    },
    {
      label: 'Dead jobs',
      value: formatCount(jobs.dead),
      hint: `${formatCount(queue.dead)} in the dead-letter queue`,
      alert: jobs.dead > 0,
    },
    {
      label: 'Workers',
      value: formatCount(queue.consumers),
      hint: 'Connected to the queue',
      alert: queue.consumers === 0,
    },
    {
      label: 'Steps not started',
      value: formatCount(jobs.notStarted),
      hint: 'Waiting on an earlier step',
    },
  ];
}

function TileGrid({ tiles }: { readonly tiles: readonly StatTileProps[] }): ReactElement {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      {tiles.map((tile) => (
        <StatTile key={tile.label} {...tile} />
      ))}
    </div>
  );
}

function VideoTiles({ stats }: { readonly stats: VideoStats }): ReactElement {
  return <TileGrid tiles={videoTiles(stats)} />;
}

function JobTiles({ stats }: { readonly stats: JobStats }): ReactElement {
  return <TileGrid tiles={jobTiles(stats)} />;
}

export { JobTiles, VideoTiles };
