import type { FormEvent, ReactElement, ReactNode } from 'react';
import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { useAuth } from '../../auth/auth-context';
import { ErrorMessage } from '../../components/feedback';

interface AuthCardProps {
  readonly title: string;
  readonly subtitle: string;
  readonly submitLabel: string;
  readonly footer: ReactNode;
  readonly children: ReactNode;
  readonly onSubmit: (form: FormData) => Promise<void>;
}

function safeNext(next: string | null): string {
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/';
}

function useSubmit(onSubmit: AuthCardProps['onSubmit']): {
  readonly pending: boolean;
  readonly error: unknown;
  readonly handle: (event: FormEvent<HTMLFormElement>) => void;
} {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const handle = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setPending(true);
    setError(null);
    onSubmit(new FormData(event.currentTarget))
      .catch(setError)
      .finally(() => setPending(false));
  };

  return { pending, error, handle };
}

function AuthCard(props: AuthCardProps): ReactElement {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { pending, error, handle } = useSubmit(props.onSubmit);

  if (user) {
    return <Navigate to={safeNext(params.get('next'))} replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={handle} className="card w-full max-w-sm space-y-5 p-8">
        <div className="space-y-1 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto mb-3 size-10" />
          <h1 className="text-xl font-semibold">{props.title}</h1>
          <p className="text-sm text-slate-500">{props.subtitle}</p>
        </div>
        {props.children}
        {error ? <ErrorMessage error={error} /> : null}
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? 'Please wait…' : props.submitLabel}
        </button>
        <p className="text-center text-sm text-slate-500">{props.footer}</p>
      </form>
    </div>
  );
}

interface FieldProps {
  readonly label: string;
  readonly name: string;
  readonly type?: string;
  readonly autoComplete?: string;
  readonly minLength?: number;
}

function Field({ label, name, type = 'text', autoComplete, minLength }: FieldProps): ReactElement {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        className="field"
        name={name}
        type={type}
        autoComplete={autoComplete}
        minLength={minLength}
        required
      />
    </label>
  );
}

export { AuthCard, Field, safeNext };
