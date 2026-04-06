// ---------------------------------------------------------------------------
// TopBar — fantasy-styled top navigation bar
// ---------------------------------------------------------------------------

import { useAuth } from '../../hooks/useAuth';

export function TopBar() {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <header
      style={{
        height: '3.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--color-border)',
        background: 'linear-gradient(90deg, var(--color-surface) 0%, rgba(14,19,32,0.95) 100%)',
        padding: '0 1.5rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative shimmer line at bottom of header */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '1px',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(124,92,191,0.4) 30%, rgba(201,168,76,0.3) 60%, transparent 100%)',
        }}
      />

      {/* Left — breadcrumb / subtitle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span
          style={{
            fontSize: '0.72rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.15em',
            color: 'var(--color-text-dim)',
            textTransform: 'uppercase',
          }}
        >
          D&amp;D 5e Virtual Tabletop
        </span>
        <span style={{ color: 'var(--color-text-dim)', fontSize: '0.65rem' }}>✦</span>
        <span
          style={{
            fontSize: '0.72rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.12em',
            color: 'var(--color-text-dim)',
            textTransform: 'uppercase',
          }}
        >
          Realm of NomenOmen
        </span>
      </div>

      {/* Right — user info + logout */}
      {user && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {/* User name with rune prefix */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            <span
              style={{
                fontSize: '10px',
                color: 'var(--color-primary-hover)',
                animation: 'twinkle 2s ease-in-out infinite',
              }}
            >
              ◈
            </span>
            <span
              style={{
                fontSize: '0.82rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
                color: 'var(--color-text-muted)',
              }}
            >
              {user.username}
            </span>
          </div>

          {/* Separator */}
          <div
            style={{
              width: '1px',
              height: '18px',
              background: 'var(--color-border)',
            }}
          />

          {/* Logout button */}
          <button
            onClick={() => logout()}
            disabled={isLoggingOut}
            className="btn-fantasy-ghost"
            style={{
              fontSize: '0.72rem',
              padding: '0.3rem 0.875rem',
            }}
          >
            {isLoggingOut ? 'Departing…' : 'Leave Realm'}
          </button>
        </div>
      )}
    </header>
  );
}
