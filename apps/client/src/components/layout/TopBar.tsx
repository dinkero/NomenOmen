// ---------------------------------------------------------------------------
// TopBar — full navigation bar: logo + nav links + user section
// ---------------------------------------------------------------------------

import { NavLink } from 'react-router';
import { useAuth } from '../../hooks/useAuth';

const navLinks = [
  { to: '/', label: 'Hall', icon: '⊕', end: true },
  { to: '/characters/new', label: 'New Champion', icon: '✦', end: false },
  { to: '/srd/spells', label: 'Spells', icon: '◈', end: false },
  { to: '/srd/items', label: 'Items', icon: '⬡', end: false },
] as const;

const navLinkCls = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'topnav-link topnav-link--active' : 'topnav-link';

export function TopBar() {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <header
      style={{
        height: '4rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--color-border)',
        background:
          'linear-gradient(90deg, rgba(8,11,18,0.98) 0%, rgba(14,19,32,0.97) 50%, rgba(8,11,18,0.98) 100%)',
        padding: '0 2rem',
        position: 'relative',
        overflow: 'hidden',
        backdropFilter: 'blur(12px)',
        gap: '2rem',
      }}
    >
      {/* Shimmer bottom line */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '1px',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(124,92,191,0.5) 25%, rgba(201,168,76,0.4) 50%, rgba(124,92,191,0.5) 75%, transparent 100%)',
        }}
      />
      {/* Subtle top glow */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '60%',
          height: '1px',
          background:
            'linear-gradient(90deg, transparent, rgba(124,92,191,0.2), transparent)',
        }}
      />

      {/* ── Logo / Brand ─────────────────────────────────────────────── */}
      <NavLink
        to="/"
        style={{ textDecoration: 'none', color: 'inherit', flexShrink: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          {/* Spinning rune rings */}
          <div style={{ position: 'relative', width: '30px', height: '30px', flexShrink: 0 }}>
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: '-5px',
                borderRadius: '50%',
                border: '1px solid rgba(124,92,191,0.35)',
                animation: 'rune-spin 12s linear infinite',
              }}
            />
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: '-1px',
                borderRadius: '50%',
                border: '1px dashed rgba(201,168,76,0.25)',
                animation: 'rune-spin 18s linear infinite reverse',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px',
                color: 'var(--color-gold)',
              }}
            >
              ⚔
            </div>
          </div>

          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.15rem',
              letterSpacing: '0.14em',
              fontWeight: 700,
            }}
            className="text-shimmer-gold"
          >
            NomenOmen
          </span>
        </div>
      </NavLink>

      {/* ── Center nav links ─────────────────────────────────────────── */}
      <nav
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          flex: 1,
          justifyContent: 'center',
        }}
      >
        {navLinks.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={navLinkCls}>
            <span style={{ fontSize: '11px', opacity: 0.75 }}>{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </nav>

      {/* ── Right: user info + logout ─────────────────────────────────── */}
      {user && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexShrink: 0 }}>
          {/* User pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.3rem 0.75rem',
              borderRadius: '999px',
              background: 'rgba(124,92,191,0.08)',
              border: '1px solid rgba(124,92,191,0.2)',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: 'var(--color-success)',
                boxShadow: '0 0 6px var(--color-success)',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontSize: '0.78rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
                color: 'var(--color-text-muted)',
              }}
            >
              {user.username}
            </span>
          </div>

          {/* Logout */}
          <button
            onClick={() => logout()}
            disabled={isLoggingOut}
            className="btn-fantasy-ghost"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.875rem', whiteSpace: 'nowrap' }}
          >
            {isLoggingOut ? 'Departing…' : 'Leave Realm'}
          </button>
        </div>
      )}
    </header>
  );
}
