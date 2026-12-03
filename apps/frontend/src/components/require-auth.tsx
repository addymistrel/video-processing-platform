import type { ReactElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { useAuth } from '../auth/auth-context';
import { Spinner } from './feedback';

function RequireAuth(): ReactElement {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Spinner label="Signing you in" />;
  }

  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);

    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <Outlet />;
}

export { RequireAuth };
