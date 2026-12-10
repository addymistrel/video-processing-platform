import type { Job } from '@platform/contracts';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '../../components/status-badge';
import { formatDate } from '../../lib/format';
import { STEP_LABELS } from '../../lib/jobs';

interface JobTableProps {
  readonly jobs: readonly Job[];
  readonly retryingId: string | null;
  readonly onRetry: (id: string) => void;
}

type JobRowProps = { readonly job: Job } & Omit<JobTableProps, 'jobs'>;

const COLUMNS = ['Video', 'Step', 'Status', 'Attempts', 'Last error', 'Updated', ''];

function RetryCell({ job, retryingId, onRetry }: JobRowProps): ReactElement | null {
  if (job.status !== 'DEAD') {
    return null;
  }

  return (
    <button
      type="button"
      className="btn-secondary px-3 py-1.5"
      disabled={retryingId !== null}
      onClick={() => onRetry(job.id)}
    >
      {retryingId === job.id ? 'Retrying…' : 'Retry'}
    </button>
  );
}

function JobRow({ job, ...actions }: JobRowProps): ReactElement {
  return (
    <tr className="align-top">
      <td className="max-w-56 py-3 pr-4">
        <Link
          to={`/videos/${job.videoId}`}
          className="block truncate text-indigo-700 hover:underline"
        >
          {job.videoTitle}
        </Link>
      </td>
      <td className="py-3 pr-4 whitespace-nowrap text-slate-700">{STEP_LABELS[job.type]}</td>
      <td className="py-3 pr-4">
        <StatusBadge status={job.status} />
        {job.status === 'RUNNING' ? (
          <span className="ml-2 text-xs text-slate-500 tabular-nums">{job.progress}%</span>
        ) : null}
      </td>
      <td className="py-3 pr-4 text-slate-600 tabular-nums">{job.attempts}</td>
      <td className="max-w-72 py-3 pr-4 text-xs break-words text-rose-600">
        {job.lastError ?? <span className="text-slate-400">—</span>}
      </td>
      <td className="py-3 pr-4 whitespace-nowrap text-slate-500">{formatDate(job.updatedAt)}</td>
      <td className="py-3 text-right">
        <RetryCell job={job} {...actions} />
      </td>
    </tr>
  );
}

function JobTable({ jobs, ...actions }: JobTableProps): ReactElement {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            {COLUMNS.map((column) => (
              <th key={column} className="pb-2 pr-4 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} {...actions} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export { JobTable };
