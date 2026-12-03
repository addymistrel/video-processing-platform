import type { CreateSessionRequest, RegisterUserRequest, UserResponse } from '@platform/contracts';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement, ReactNode } from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import * as authApi from '../api/auth-api';
import { isCancelledRequest, setSessionExpiredHandler } from '../api/http-client';

interface AuthContextValue {
  readonly user: UserResponse | null;
  readonly loading: boolean;
  readonly login: (input: CreateSessionRequest) => Promise<void>;
  readonly register: (input: RegisterUserRequest) => Promise<void>;
  readonly logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function useRestoredSession(): [UserResponse | null, (user: UserResponse | null) => void, boolean] {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [loading, setLoading] = useState(authApi.hasStoredSession);

  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));

    if (!authApi.hasStoredSession()) {
      return undefined;
    }

    const controller = new AbortController();

    authApi
      .fetchCurrentUser(controller.signal)
      .then((current) => {
        setUser(current);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!isCancelledRequest(error)) {
          setUser(null);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  return [user, setUser, loading];
}

function AuthProvider({ children }: { readonly children: ReactNode }): ReactElement {
  const queryClient = useQueryClient();
  const [user, setUser, loading] = useRestoredSession();

  const login = useCallback(
    async (input: CreateSessionRequest) => setUser(await authApi.login(input)),
    [setUser],
  );
  const register = useCallback(
    async (input: RegisterUserRequest) => setUser(await authApi.register(input)),
    [setUser],
  );
  const logout = useCallback(async () => {
    await authApi.logout();
    queryClient.clear();
    setUser(null);
  }, [queryClient, setUser]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}

export { AuthProvider, useAuth };
