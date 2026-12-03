import type { ReactElement, ReactNode } from 'react';

import { errorMessage, isCancelledRequest } from '../api/http-client';

function Spinner({ label = 'Loading' }: { readonly label?: string }): ReactElement {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500">
      <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
      {label}…
    </div>
  );
}

function ErrorMessage({ error }: { readonly error: unknown }): ReactElement | null {
  if (isCancelledRequest(error)) {
    return null;
  }

  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
    >
      {errorMessage(error)}
    </div>
  );
}

interface EmptyStateProps {
  readonly title: string;
  readonly children?: ReactNode;
}

function EmptyState({ title, children }: EmptyStateProps): ReactElement {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
      <p className="text-base font-semibold text-slate-800">{title}</p>
      {children}
    </div>
  );
}

export { EmptyState, ErrorMessage, Spinner };
