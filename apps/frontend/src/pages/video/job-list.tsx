import type { VideoDetails } from '@platform/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';

import { retryJob } from '../../api/videos-api';
import { ErrorMessage } from '../../components/feedback';
import { ProgressBar } from '../../components/progress-bar';
import { StatusBadge } from '../../components/status-badge';

type VideoJob = VideoDetails['jobs'][number];

interface JobRowProps {
  readonly job: VideoJob;
  readonly onRetry: (id: string) => void;
  readonly retrying: boolean;
}

const STEP_LABELS: Readonly<Record<VideoJob['type'], string>> = {
  PROBE: 'Read metadata',
  THUMBNAIL: 'Create thumbnail',
  TRANSCODE: 'Transcode renditions',
  HLS: 'Package for streaming',
};

function toneFor(job: VideoJob): 'emerald' | 'rose' | 'indigo' {
  if (job.status === 'SUCCEEDED') {
    return 'emerald';
  }

  return job.status === 'DEAD' ? 'rose' : 'indigo';
}

function JobHeader({ job }: { readonly job: VideoJob }): ReactElement {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-slate-800">{STEP_LABELS[job.type]}</span>
      <div className="flex items-center gap-2">
        {job.attempts > 1 ? (
          <span className="text-xs text-slate-400">attempt {job.attempts}</span>
        ) : null}
        <StatusBadge status={job.status} />
      </div>
    </div>
  );
}

function JobRow({ job, onRetry, retrying }: JobRowProps): ReactElement {
  return (
    <li className="space-y-2">
      <JobHeader job={job} />
      <ProgressBar value={job.progress} tone={toneFor(job)} label={`${job.type} progress`} />
      {job.lastError ? <p className="text-xs break-words text-rose-600">{job.lastError}</p> : null}
      {job.status === 'DEAD' ? (
        <button
          type="button"
          className="btn-secondary px-3 py-1.5"
          disabled={retrying}
          onClick={() => onRetry(job.id)}
        >
          {retrying ? 'Retrying…' : 'Retry this step'}
        </button>
      ) : null}
    </li>
  );
}

function JobList({ video }: { readonly video: VideoDetails }): ReactElement {
  const queryClient = useQueryClient();
  const retry = useMutation({
    mutationFn: retryJob,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['video', video.id] }),
  });

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Processing</h2>
      <ul className="space-y-4">
        {video.jobs.map((job) => (
          <JobRow
            key={job.id}
            job={job}
            onRetry={(id) => retry.mutate(id)}
            retrying={retry.isPending}
          />
        ))}
      </ul>
      {retry.error ? <ErrorMessage error={retry.error} /> : null}
    </section>
  );
}

export { JobList };
