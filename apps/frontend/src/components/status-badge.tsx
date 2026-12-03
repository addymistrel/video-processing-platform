import type { JobStatus, VideoStatus } from '@platform/contracts';
import type { ReactElement } from 'react';

type BadgeStatus = VideoStatus | JobStatus;

const STYLES: Readonly<Record<BadgeStatus, string>> = {
  UPLOADING: 'bg-sky-100 text-sky-700',
  UPLOADED: 'bg-sky-100 text-sky-700',
  QUEUED: 'bg-amber-100 text-amber-700',
  PENDING: 'bg-slate-100 text-slate-600',
  PROCESSING: 'bg-indigo-100 text-indigo-700',
  RUNNING: 'bg-indigo-100 text-indigo-700',
  READY: 'bg-emerald-100 text-emerald-700',
  SUCCEEDED: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-rose-100 text-rose-700',
  DEAD: 'bg-rose-200 text-rose-800',
};

function StatusBadge({ status }: { readonly status: BadgeStatus }): ReactElement {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${STYLES[status]}`}
    >
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}

export { StatusBadge };

export type { BadgeStatus };
