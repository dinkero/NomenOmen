// ---------------------------------------------------------------------------
// Auth service — API calls for authentication — Milestone 1
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  AuthResponse,
  RegisterInput,
  LoginInput,
  MeResponse,
} from '../types';

export function register(input: RegisterInput): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function login(input: LoginInput): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logout(): Promise<void> {
  return apiFetch<void>('/auth/logout', {
    method: 'POST',
  });
}

export function getMe(): Promise<MeResponse> {
  return apiFetch<MeResponse>('/auth/me');
}
