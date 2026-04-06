// ---------------------------------------------------------------------------
// RegisterForm — Fantasy-styled registration form
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { registerSchema } from '@nomenomen/shared';
import { useAuth } from '../../hooks/useAuth';
import { ApiRequestError } from '../../services/api';

const fieldLabel: React.CSSProperties = {
  fontSize: '0.72rem',
  fontFamily: 'var(--font-display)',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: 'var(--color-text-muted)',
};

export function RegisterForm() {
  const { register, isRegistering, registerError } = useAuth();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors({});

    const result = registerSchema.safeParse({ email, username, password });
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
      await register(result.data);
    } catch {
      // Error is captured in registerError from the mutation
    }
  };

  const serverMessage =
    registerError instanceof ApiRequestError
      ? registerError.message
      : registerError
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
          }}
        >
          ✕ {serverMessage}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
        <label htmlFor="register-email" style={fieldLabel}>
          Email
        </label>
        <input
          id="register-email"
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
        <label htmlFor="register-username" style={fieldLabel}>
          Adventurer Name
        </label>
        <input
          id="register-username"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="fantasy-input"
          placeholder="Your hero's name"
          required
        />
        {validationErrors['username'] && (
          <p
            style={{
              fontSize: '0.72rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            {validationErrors['username']}
          </p>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
        <label htmlFor="register-password" style={fieldLabel}>
          Secret Word
        </label>
        <input
          id="register-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="fantasy-input"
          placeholder="Min 8 characters"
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
        disabled={isRegistering}
        className="btn-fantasy"
        style={{
          marginTop: '0.5rem',
          width: '100%',
          padding: '0.625rem 1rem',
          opacity: isRegistering ? 0.6 : 1,
          cursor: isRegistering ? 'not-allowed' : 'pointer',
        }}
      >
        {isRegistering ? '✦ Forging your legend…' : 'Begin the Journey'}
      </button>
    </form>
  );
}
