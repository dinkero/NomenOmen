// ---------------------------------------------------------------------------
// LoginForm — Milestone 1
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { loginSchema } from '@baldur/shared';
import { useAuth } from '../../hooks/useAuth';
import { ApiRequestError } from '../../services/api';

export function LoginForm() {
  const { login, isLoggingIn, loginError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors({});

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const errs: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0];
        if (key) errs[String(key)] = issue.message;
      }
      setValidationErrors(errs);
      return;
    }

    try {
      await login(result.data);
    } catch {
      // Error is captured in loginError from the mutation
    }
  };

  const serverMessage =
    loginError instanceof ApiRequestError
      ? loginError.message
      : loginError
        ? 'An unexpected error occurred'
        : null;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {serverMessage && (
        <div className="rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {serverMessage}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="login-email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
          placeholder="you@example.com"
          required
        />
        {validationErrors['email'] && (
          <p className="text-xs text-red-400">{validationErrors['email']}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="login-password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
          placeholder="••••••••"
          required
        />
        {validationErrors['password'] && (
          <p className="text-xs text-red-400">
            {validationErrors['password']}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isLoggingIn}
        className="mt-2 rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
      >
        {isLoggingIn ? 'Signing in…' : 'Sign In'}
      </button>
    </form>
  );
}
