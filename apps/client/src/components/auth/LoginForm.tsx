// ---------------------------------------------------------------------------
// LoginForm — Fantasy-styled auth form
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { loginSchema } from '@nomenomen/shared';
import { useAuth } from '../../hooks/useAuth';
import { ApiRequestError } from '../../services/api';

export function LoginForm() {
  const { login, isLoggingIn, loginError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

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
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {serverMessage && (
        <div
          style={{
            padding: '0.625rem 0.875rem',
            borderRadius: '6px',
            background: 'rgba(224,82,82,0.1)',
            border: '1px solid rgba(224,82,82,0.25)',
            fontSize: '0.78rem',
            color: '#e05252',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.03em',
          }}
        >
          ✕ {serverMessage}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
        <label
          htmlFor="login-email"
          style={{
            fontSize: '0.72rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
          }}
        >
          Email
        </label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="fantasy-input"
          placeholder="you@example.com"
          required
        />
        {validationErrors['email'] && (
          <p
            style={{
              fontSize: '0.72rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            {validationErrors['email']}
          </p>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
        <label
          htmlFor="login-password"
          style={{
            fontSize: '0.72rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--color-text-muted)',
          }}
        >
          Password
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="fantasy-input"
          placeholder="••••••••"
          required
        />
        {validationErrors['password'] && (
          <p
            style={{
              fontSize: '0.72rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            {validationErrors['password']}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isLoggingIn}
        className="btn-fantasy"
        style={{
          marginTop: '0.5rem',
          width: '100%',
          padding: '0.625rem 1rem',
          opacity: isLoggingIn ? 0.6 : 1,
          cursor: isLoggingIn ? 'not-allowed' : 'pointer',
        }}
      >
        {isLoggingIn ? '✦ Entering…' : 'Enter the Realm'}
      </button>
    </form>
  );
}
