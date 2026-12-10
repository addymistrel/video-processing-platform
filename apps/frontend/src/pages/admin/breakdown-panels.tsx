import type { JobStats, VideoStats } from '@platform/contracts';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { StatusBadge } from '../../components/status-badge';
import { videoStatusShares } from '../../lib/dashboard';
import { formatCount, formatElapsed } from '../../lib/format';
import { STEP_LABELS } from '../../lib/jobs';

function VideoStatusPanel({ stats }: { readonly stats: VideoStats }): ReactElement {
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Videos by status</h2>
      <ul className="space-y-3">
        {videoStatusShares(stats).map(({ status, count, share }) => (
          <li key={status} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3">
            <Link to={`/?status=${status}`} className="justify-self-start" title="Browse these">
              <StatusBadge status={status} />
            </Link>
            <div className="h-2 rounded bg-slate-100" title={`${status}: ${count}`}>
              <div
                className="h-2 rounded bg-indigo-500"
                style={{ width: `${Math.round(share * 100)}%` }}
              />
            </div>
            <span className="text-right text-sm text-slate-700 tabular-nums">
              {formatCount(count)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StepTimesPanel({ stats }: { readonly stats: JobStats }): ReactElement {
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-sm font-semibold text-slate-900">Average time per step</h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="pb-2 font-medium">Step</th>
            <th className="pb-2 text-right font-medium">Succeeded</th>
            <th className="pb-2 text-right font-medium">Average</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {stats.byType.map((row) => (
            <tr key={row.type}>
              <td className="py-2 text-slate-800">{STEP_LABELS[row.type]}</td>
              <td className="py-2 text-right text-slate-600 tabular-nums">
                {formatCount(row.succeeded)}
              </td>
              <td className="py-2 text-right text-slate-800 tabular-nums">
                {formatElapsed(row.averageSeconds)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export { StepTimesPanel, VideoStatusPanel };
