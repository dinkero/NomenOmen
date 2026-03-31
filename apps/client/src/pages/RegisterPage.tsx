// ---------------------------------------------------------------------------
// RegisterPage — Milestone 1
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import { RegisterForm } from '../components/auth/RegisterForm';

export function RegisterPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
        <h1 className="mb-1 text-center text-2xl font-bold">
          Create Account
        </h1>
        <p className="mb-6 text-center text-sm text-[var(--color-text-muted)]">
          Join the adventure
        </p>
        <RegisterForm />
        <p className="mt-4 text-center text-sm text-[var(--color-text-muted)]">
          Already have an account?{' '}
          <Link
            to="/login"
            className="text-[var(--color-primary)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
