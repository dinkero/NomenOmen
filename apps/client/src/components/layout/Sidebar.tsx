// ---------------------------------------------------------------------------
// Sidebar — fantasy-styled navigation sidebar
// ---------------------------------------------------------------------------

import { NavLink, useMatch } from 'react-router';

const mainLinks = [
  { to: '/', label: 'Dashboard', icon: '⊕', end: true },
  { to: '/characters/new', label: 'New Character', icon: '✦', end: false },
] as const;

const referenceLinks = [
  { to: '/srd/spells', label: 'Spell Browser', icon: '◈' },
  { to: '/srd/items', label: 'Item Browser', icon: '⬡' },
] as const;

const navLinkCls = ({ isActive }: { isActive: boolean }) =>
  `nav-fantasy ${isActive ? 'active' : ''}`;

export function Sidebar() {
  // Detect current campaign from URL to show campaign-scoped links
  const campaignMatch = useMatch('campaigns/:id/*') ?? useMatch('campaigns/:id');
  const campaignId = campaignMatch?.params.id;

  return (
    <aside
      style={{
        width: '14rem',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        background: 'linear-gradient(180deg, var(--color-surface) 0%, rgba(10,13,26,0.98) 100%)',
        borderRight: '1px solid var(--color-border)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative top gradient glow */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '120px',
          background:
            'radial-gradient(ellipse at 50% 0%, rgba(124,92,191,0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Logo / Brand */}
      <div
        style={{
          height: '3.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.625rem',
          padding: '0 1rem',
          borderBottom: '1px solid var(--color-border)',
          position: 'relative',
        }}
      >
        {/* Spinning rune ring behind logo icon */}
        <div style={{ position: 'relative', width: '28px', height: '28px', flexShrink: 0 }}>
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: '-4px',
              borderRadius: '50%',
              border: '1px solid rgba(124,92,191,0.35)',
              animation: 'rune-spin 10s linear infinite',
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px solid rgba(201,168,76,0.2)',
              animation: 'rune-spin 15s linear infinite reverse',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              color: 'var(--color-gold)',
            }}
          >
            ⚔
          </div>
        </div>

        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.1rem',
            letterSpacing: '0.12em',
            fontWeight: 700,
          }}
          className="text-shimmer-gold"
        >
          NomenOmen
        </span>
      </div>

      {/* Main Navigation */}
      <nav
        style={{
          flex: 1,
          padding: '0.75rem 0.625rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.125rem',
        }}
      >
        <p
          style={{
            padding: '0 0.75rem',
            paddingBottom: '0.375rem',
            fontSize: '0.6rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--color-text-dim)',
          }}
        >
          Navigation
        </p>
        {mainLinks.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={navLinkCls}>
            <span style={{ fontSize: '10px', opacity: 0.7 }}>{link.icon}</span>
            {link.label}
          </NavLink>
        ))}
      </nav>

      {/* Decorative divider */}
      <div
        style={{
          margin: '0 1rem',
          height: '1px',
          background: 'linear-gradient(90deg, transparent, var(--color-border-glow), transparent)',
        }}
      />

      {/* Reference Links */}
      <div
        style={{
          padding: '0.75rem 0.625rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.125rem',
        }}
      >
        <p
          style={{
            padding: '0 0.75rem',
            paddingBottom: '0.375rem',
            fontSize: '0.6rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'var(--color-text-dim)',
          }}
        >
          SRD Reference
        </p>
        {referenceLinks.map((link) => (
          <NavLink key={link.to} to={link.to} className={navLinkCls}>
            <span style={{ fontSize: '10px', opacity: 0.7 }}>{link.icon}</span>
            {link.label}
          </NavLink>
        ))}

        {/* Campaign-specific links — only shown when inside a campaign */}
        {campaignId && (
          <>
            <p
              style={{
                padding: '0.5rem 0.75rem 0.375rem',
                fontSize: '0.6rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: 'var(--color-text-dim)',
              }}
            >
              Campaign
            </p>
            <NavLink to={`/campaigns/${campaignId}/content`} className={navLinkCls}>
              <span style={{ fontSize: '10px', opacity: 0.7 }}>📚</span>
              Content Library
            </NavLink>
          </>
        )}
      </div>

      {/* Bottom rune decoration */}
      <div
        aria-hidden
        style={{
          padding: '0.75rem 1rem',
          borderTop: '1px solid var(--color-border)',
          display: 'flex',
          justifyContent: 'center',
          gap: '0.75rem',
        }}
      >
        {['᚛', '⟡', '᚜'].map((r, i) => (
          <span
            key={i}
            style={{
              fontSize: '12px',
              color: 'var(--color-text-dim)',
              animation: `twinkle ${2 + i * 0.7}s ${i * 0.4}s ease-in-out infinite`,
            }}
          >
            {r}
          </span>
        ))}
      </div>
    </aside>
  );
}
