import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { useAuth } from '../../auth/auth-context';
import { AuthCard, Field } from './auth-card';

function LoginLink(): ReactElement {
  const { search } = useLocation();

  return (
    <>
      Already registered?{' '}
      <Link to={`/login${search}`} className="font-medium text-indigo-600 hover:underline">
        Log in
      </Link>
    </>
  );
}

function RegisterPage(): ReactElement {
  const { register } = useAuth();

  return (
    <AuthCard
      title="Create your account"
      subtitle="Upload videos and stream them in any quality"
      submitLabel="Create account"
      onSubmit={(form) =>
        register({
          name: String(form.get('name')),
          email: String(form.get('email')),
          password: String(form.get('password')),
        })
      }
      footer={<LoginLink />}
    >
      <Field label="Name" name="name" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field
        label="Password (8+ characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
    </AuthCard>
  );
}

export { RegisterPage };
