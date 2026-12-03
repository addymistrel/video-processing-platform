import type { ReactElement } from 'react';

interface ProgressBarProps {
  readonly value: number;
  readonly tone?: 'indigo' | 'emerald' | 'rose';
  readonly label?: string;
}

const TONES = { indigo: 'bg-indigo-500', emerald: 'bg-emerald-500', rose: 'bg-rose-500' };

function ProgressBar({ value, tone = 'indigo', label }: ProgressBarProps): ReactElement {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${TONES[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export { ProgressBar };
