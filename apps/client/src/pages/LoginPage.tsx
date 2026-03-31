// ---------------------------------------------------------------------------
// LoginPage — Milestone 1
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import { LoginForm } from '../components/auth/LoginForm';

export function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
        <h1 className="mb-1 text-center text-2xl font-bold">Welcome Back</h1>
        <p className="mb-6 text-center text-sm text-[var(--color-text-muted)]">
          Sign in to BALDUR
        </p>
        <LoginForm />
        <p className="mt-4 text-center text-sm text-[var(--color-text-muted)]">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            className="text-[var(--color-primary)] hover:underline"
          >
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
