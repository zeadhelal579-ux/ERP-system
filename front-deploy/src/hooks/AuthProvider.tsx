// Manages the authenticated session and clears cached data on logout.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { demoRoles, isDemoRole } from '@/demo/roles';
import {
  isDemoMode,
  apiClient,
  registerUnauthorizedHandler,
  setAuthToken,
  unwrap,
} from '@/lib/api-client';
import type { ApiResponse, LoginResponse } from '@/lib/types/api';

import { useQueryClient } from '@tanstack/react-query';
import { AuthContext, type AuthenticatedUser } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const [user, setUser] = useState<AuthenticatedUser | null>(() => {
    const role = isDemoMode && sessionStorage.getItem('sample-role');
    if (!isDemoRole(role)) return null;
    setAuthToken(role);
    return { role, fullName: demoRoles[role] };
  });
  const [isLoading, setIsLoading] = useState(false);

  const logout = useCallback(() => {
    if (isDemoMode) sessionStorage.removeItem('sample-role');
    setAuthToken(null);
    setUser(null);
    cache.clear();
  }, [cache]);

  useEffect(() => {
    registerUnauthorizedHandler(logout);
    return () => registerUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(
    async (username: string, password: string) => {
      setIsLoading(true);
      try {
        const result = await unwrap<LoginResponse>(
          apiClient.post<ApiResponse<LoginResponse>>('/auth/login', { username, password })
        );
        if (isDemoMode) {
          if (result.userId) sessionStorage.removeItem('sample-role');
          else sessionStorage.setItem('sample-role', result.role);
        }
        setAuthToken(result.token);
        cache.clear();
        setUser({
          userId: result.userId,
          disabledWrites: result.disabledWrites,
          fullName: result.fullName,
          role: result.role,
        });
      } finally {
        setIsLoading(false);
      }
    },
    [cache]
  );

  const value = useMemo(
    () => ({ user, isAuthenticated: user !== null, isLoading, login, logout }),
    [user, isLoading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
