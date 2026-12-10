import type { ReactElement } from 'react';
import { Outlet } from 'react-router';

import { useAuth } from '../auth/auth-context';
import { EmptyState } from './feedback';

function RequireAdmin(): ReactElement {
  const { user } = useAuth();

  if (user?.role !== 'admin') {
    return (
      <EmptyState title="Admins only">
        <p className="text-sm text-slate-500">You need an admin account to open the dashboard.</p>
      </EmptyState>
    );
  }

  return <Outlet />;
}

export { RequireAdmin };
