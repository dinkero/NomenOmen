// ---------------------------------------------------------------------------
// useAuth — TanStack Query + Zustand auth hook — Milestone 1
// ---------------------------------------------------------------------------

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { useAuthStore } from '../stores/authStore';
import * as authService from '../services/auth.service';
import type { RegisterInput, LoginInput } from '../types';

/**
 * Provides auth mutations (login, register, logout) and a query for the
 * current user profile. Keeps Zustand store in sync with server state.
 */
export function useAuth() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user, setAuth, clearAuth } = useAuthStore();

  // ── GET /auth/me — re-validate session on mount ────────────────────────
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: authService.getMe,
    enabled: !!useAuthStore.getState().accessToken,
    retry: false,
    staleTime: 5 * 60 * 1000, // 5 min
  });

  // ── POST /auth/register ────────────────────────────────────────────────
  const registerMutation = useMutation({
    mutationFn: (input: RegisterInput) => authService.register(input),
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken, data.refreshToken);
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      navigate('/');
    },
  });

  // ── POST /auth/login ──────────────────────────────────────────────────
  const loginMutation = useMutation({
    mutationFn: (input: LoginInput) => authService.login(input),
    onSuccess: (data) => {
      setAuth(data.user, data.accessToken, data.refreshToken);
      queryClient.invalidateQueries({ queryKey: ['auth'] });
      navigate('/');
    },
  });

  // ── POST /auth/logout ─────────────────────────────────────────────────
  const logoutMutation = useMutation({
    mutationFn: () => authService.logout(),
    onSettled: () => {
      clearAuth();
      queryClient.clear();
      navigate('/login');
    },
  });

  return {
    user,
    isAuthenticated: !!user,
    meQuery,
    register: registerMutation.mutateAsync,
    registerError: registerMutation.error,
    isRegistering: registerMutation.isPending,
    login: loginMutation.mutateAsync,
    loginError: loginMutation.error,
    isLoggingIn: loginMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
}
