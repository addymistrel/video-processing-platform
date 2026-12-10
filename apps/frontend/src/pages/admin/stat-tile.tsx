import type { ReactElement } from 'react';

interface StatTileProps {
  readonly label: string;
  readonly value: string;
  readonly hint?: string;
  readonly alert?: boolean;
}

function StatTile({ label, value, hint, alert = false }: StatTileProps): ReactElement {
  return (
    <div className={`card p-4 ${alert ? 'border-rose-200 bg-rose-50' : ''}`}>
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${alert ? 'text-rose-700' : 'text-slate-900'}`}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

export { StatTile };

export type { StatTileProps };
