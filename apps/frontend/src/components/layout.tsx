import type { ReactElement } from 'react';
import { Link, NavLink, Outlet } from 'react-router';

import { useAuth } from '../auth/auth-context';

const NAV_LINKS = [
  { to: '/', label: 'Library', end: true, adminOnly: false },
  { to: '/upload', label: 'Upload', end: false, adminOnly: false },
  { to: '/admin', label: 'Dashboard', end: false, adminOnly: true },
];

function MainNav(): ReactElement {
  const { user } = useAuth();
  const links = NAV_LINKS.filter((link) => !link.adminOnly || user?.role === 'admin');

  return (
    <nav className="flex gap-1">
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className={navClass}>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}

function navClass({ isActive }: { readonly isActive: boolean }): string {
  return `rounded-lg px-2 py-2 text-sm whitespace-nowrap sm:px-3 font-medium transition ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:text-slate-900'
  }`;
}

function UserMenu(): ReactElement | null {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium text-slate-800">{user.name}</p>
        <p className="text-xs text-slate-500">
          {user.role === 'admin' ? 'Administrator' : user.email}
        </p>
      </div>
      <button
        type="button"
        className="btn-secondary shrink-0 whitespace-nowrap"
        onClick={() => void logout()}
      >
        Log out
      </button>
    </div>
  );
}

function Layout(): ReactElement {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-6">
            <Link
              to="/"
              aria-label="Video Platform home"
              className="flex shrink-0 items-center gap-2 font-semibold text-slate-900"
            >
              <img src="/favicon.svg" alt="" className="size-7 shrink-0" />
              <span className="hidden sm:inline">Video Platform</span>
            </Link>
            <MainNav />
          </div>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

export { Layout };
