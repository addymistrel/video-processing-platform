import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { ApiError, isCancelledRequest } from './api/http-client';
import { AuthProvider } from './auth/auth-context';
import { Layout } from './components/layout';
import { RequireAdmin } from './components/require-admin';
import { RequireAuth } from './components/require-auth';
import { DashboardPage } from './pages/admin/dashboard-page';
import { LoginPage } from './pages/auth/login-page';
import { RegisterPage } from './pages/auth/register-page';
import { LibraryPage } from './pages/library/library-page';
import { NotFoundPage } from './pages/not-found-page';
import { UploadPage } from './pages/upload/upload-page';
import { VideoPage } from './pages/video/video-page';

const MAX_QUERY_RETRIES = 2;

function shouldRetry(failureCount: number, error: unknown): boolean {
  const clientError = error instanceof ApiError && error.status >= 400 && error.status < 500;

  return !clientError && !isCancelledRequest(error) && failureCount < MAX_QUERY_RETRIES;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, refetchOnWindowFocus: false, staleTime: 5_000 },
  },
});

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          { index: true, element: <LibraryPage /> },
          { path: 'upload', element: <UploadPage /> },
          { path: 'videos/:id', element: <VideoPage /> },
          {
            element: <RequireAdmin />,
            children: [{ path: 'admin', element: <DashboardPage /> }],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

function App(): ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export { App };
