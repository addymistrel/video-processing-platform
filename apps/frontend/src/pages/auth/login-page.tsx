import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { useAuth } from '../../auth/auth-context';
import { AuthCard, Field } from './auth-card';

function LoginPage(): ReactElement {
  const { login } = useAuth();
  const { search } = useLocation();

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to upload and watch your videos"
      submitLabel="Log in"
      onSubmit={(form) =>
        login({ email: String(form.get('email')), password: String(form.get('password')) })
      }
      footer={
        <>
          No account yet?{' '}
          <Link to={`/register${search}`} className="font-medium text-indigo-600 hover:underline">
            Create one
          </Link>
        </>
      }
    >
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
    </AuthCard>
  );
}

export { LoginPage };
