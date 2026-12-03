import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useEffect } from 'react';
import { Link } from 'react-router';

import { getVideo } from '../../api/videos-api';
import { ProgressBar } from '../../components/progress-bar';
import { formatBytes } from '../../lib/format';
import type { UploadItem } from '../../lib/upload-queue';
import { describeStatus, isSettled, overallProgress } from '../../lib/video-status';

const POLL_MS = 2000;

interface UploadRowProps {
  readonly item: UploadItem;
  readonly onRemove: (key: string) => void;
  readonly onSettled: (key: string, ready: boolean, error?: string) => void;
}

interface RowState {
  readonly label: string;
  readonly progress: number;
  readonly tone: 'indigo' | 'emerald' | 'rose';
}

function useProcessing(item: UploadItem, onSettled: UploadRowProps['onSettled']): RowState | null {
  const { data } = useQuery({
    queryKey: ['video', item.videoId],
    queryFn: ({ signal }) => getVideo(item.videoId ?? '', signal),
    enabled: item.phase === 'processing' && Boolean(item.videoId),
    refetchInterval: (query) =>
      query.state.data && isSettled(query.state.data.status) ? false : POLL_MS,
  });

  useEffect(() => {
    if (data && isSettled(data.status) && item.phase === 'processing') {
      const failed = data.jobs.find((job) => job.lastError)?.lastError ?? undefined;

      onSettled(item.key, data.status === 'READY', failed);
    }
  }, [data, item.key, item.phase, onSettled]);

  return data
    ? { label: describeStatus(data.status), progress: overallProgress(data), tone: 'indigo' }
    : null;
}

function rowState(item: UploadItem, processing: RowState | null): RowState {
  switch (item.phase) {
    case 'waiting':
      return { label: 'Waiting to upload', progress: 0, tone: 'indigo' };
    case 'uploading':
      return { label: `Uploading ${item.progress}%`, progress: item.progress, tone: 'indigo' };
    case 'processing':
      return processing ?? { label: 'Uploaded, starting processing', progress: 0, tone: 'indigo' };
    case 'ready':
      return { label: 'Ready to watch', progress: 100, tone: 'emerald' };
    case 'failed':
      return { label: item.error ?? 'Failed', progress: 100, tone: 'rose' };
  }
}

function RowActions({ item, onRemove }: Omit<UploadRowProps, 'onSettled'>): ReactElement {
  const busy = item.phase === 'uploading' || item.phase === 'waiting';

  return (
    <div className="flex shrink-0 gap-2">
      {item.videoId && item.phase !== 'failed' ? (
        <Link to={`/videos/${item.videoId}`} className="btn-secondary px-3 py-1.5">
          Open
        </Link>
      ) : null}
      <button
        type="button"
        className="btn-secondary px-3 py-1.5"
        onClick={() => onRemove(item.key)}
      >
        {busy ? 'Cancel' : 'Dismiss'}
      </button>
    </div>
  );
}

function UploadRow({ item, onRemove, onSettled }: UploadRowProps): ReactElement {
  const state = rowState(item, useProcessing(item, onSettled));

  return (
    <li className="card space-y-3 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-900" title={item.file.name}>
            {item.file.name}
          </p>
          <p className={`text-xs ${item.phase === 'failed' ? 'text-rose-600' : 'text-slate-500'}`}>
            {formatBytes(item.file.size)} · {state.label}
          </p>
        </div>
        <RowActions item={item} onRemove={onRemove} />
      </div>
      <ProgressBar value={state.progress} tone={state.tone} label={`${item.file.name} progress`} />
    </li>
  );
}

export { UploadRow };
