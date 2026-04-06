// ---------------------------------------------------------------------------
// LoginPage — Fantasy-themed entrance gate
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import { LoginForm } from '../components/auth/LoginForm';
import { FantasyBackground } from '../components/layout/FantasyBackground';

export function LoginPage() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        background: 'var(--color-bg)',
        overflow: 'hidden',
      }}
    >
      {/* Animated starfield background */}
      <FantasyBackground />

      {/* Central dramatic glow orb */}
      <div
        aria-hidden
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '500px',
          height: '500px',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(124,92,191,0.12) 0%, rgba(60,30,100,0.06) 50%, transparent 70%)',
          pointerEvents: 'none',
          animation: 'pulse-glow 5s ease-in-out infinite',
        }}
      />

      {/* Login card */}
      <div
        className="animate-fade-in-up"
        style={{
          position: 'relative',
          zIndex: 10,
          width: '100%',
          maxWidth: '22rem',
          margin: '1.5rem',
        }}
      >
        {/* Outer rune ring decoration */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: '-40px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '80px',
            height: '80px',
          }}
        >
          {/* Outer ring */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px solid rgba(201,168,76,0.25)',
              animation: 'rune-spin 12s linear infinite',
            }}
          />
          {/* Inner ring */}
          <div
            style={{
              position: 'absolute',
              inset: '10px',
              borderRadius: '50%',
              border: '1px solid rgba(124,92,191,0.35)',
              animation: 'rune-spin 8s linear infinite reverse',
            }}
          />
          {/* Center symbol */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
              color: 'var(--color-gold)',
              animation: 'pulse-gold 3s ease-in-out infinite',
            }}
          >
            ⚔
          </div>
        </div>

        {/* Card */}
        <div
          style={{
            background: 'linear-gradient(145deg, rgba(14,19,32,0.98) 0%, rgba(20,25,40,0.96) 100%)',
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            padding: '2.5rem 2rem 2rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 0 40px rgba(0,0,0,0.6), 0 0 80px rgba(124,92,191,0.08)',
          }}
        >
          {/* Subtle corner ornaments */}
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '40px',
              height: '40px',
              borderTop: '1px solid rgba(201,168,76,0.2)',
              borderLeft: '1px solid rgba(201,168,76,0.2)',
              borderTopLeftRadius: '10px',
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: '40px',
              height: '40px',
              borderTop: '1px solid rgba(201,168,76,0.2)',
              borderRight: '1px solid rgba(201,168,76,0.2)',
              borderTopRightRadius: '10px',
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              width: '40px',
              height: '40px',
              borderBottom: '1px solid rgba(201,168,76,0.2)',
              borderLeft: '1px solid rgba(201,168,76,0.2)',
              borderBottomLeftRadius: '10px',
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: '40px',
              height: '40px',
              borderBottom: '1px solid rgba(201,168,76,0.2)',
              borderRight: '1px solid rgba(201,168,76,0.2)',
              borderBottomRightRadius: '10px',
            }}
          />

          {/* Card inner glow */}
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse at 50% 0%, rgba(124,92,191,0.06) 0%, transparent 60%)',
              pointerEvents: 'none',
            }}
          />

          {/* Header */}
          <div style={{ textAlign: 'center', marginBottom: '1.5rem', position: 'relative' }}>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.5rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                marginBottom: '0.25rem',
              }}
              className="text-shimmer-gold"
            >
              Enter the Realm
            </h1>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--color-text-dim)',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
              }}
            >
              Sign in to NomenOmen
            </p>
          </div>

          {/* Divider */}
          <div className="fantasy-divider" style={{ marginBottom: '1.5rem' }}>
            ✦
          </div>

          {/* Form */}
          <LoginForm />

          {/* Register link */}
          <p
            style={{
              marginTop: '1.25rem',
              textAlign: 'center',
              fontSize: '0.78rem',
              color: 'var(--color-text-dim)',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.04em',
            }}
          >
            No account?{' '}
            <Link
              to="/register"
              style={{
                color: 'var(--color-primary-hover)',
                textDecoration: 'none',
                transition: 'color 0.2s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-gold)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-primary-hover)')}
            >
              Begin your legend
            </Link>
          </p>
        </div>

        {/* Bottom rune row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '1rem',
            marginTop: '1.25rem',
          }}
        >
          {['᚛', '⟡', '◈', '⟡', '᚜'].map((r, i) => (
            <span
              key={i}
              style={{
                fontSize: '11px',
                color: 'var(--color-text-dim)',
                animation: `twinkle ${1.5 + i * 0.3}s ${i * 0.2}s ease-in-out infinite`,
              }}
            >
              {r}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
