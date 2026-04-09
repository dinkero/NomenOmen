// ---------------------------------------------------------------------------
// CampaignCard — redesigned: big immersive card with glow hover
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Campaign } from '../../types';
import { formatDate, capitalize } from '../../utils/format';

interface CampaignCardProps {
  campaign: Campaign;
}

const statusConfig = {
  active: {
    cls: 'badge-active',
    icon: '◉',
    glow: 'rgba(61,184,122,0.25)',
    bar: 'var(--color-success)',
  },
  paused: {
    cls: 'badge-paused',
    icon: '◎',
    glow: 'rgba(224,160,48,0.25)',
    bar: 'var(--color-warning)',
  },
  ended: {
    cls: 'badge-ended',
    icon: '○',
    glow: 'rgba(74,85,104,0.15)',
    bar: 'var(--color-text-dim)',
  },
} as const;

// Stable accent per campaign name
const CAMPAIGN_ACCENTS = [
  '#7c5cbf', '#c9a84c', '#3d6bbf', '#bf5c5c', '#5cbfaa',
];
function nameAccent(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return CAMPAIGN_ACCENTS[Math.abs(h) % CAMPAIGN_ACCENTS.length]!;
}

export function CampaignCard({ campaign }: CampaignCardProps) {
  const status = statusConfig[campaign.status as keyof typeof statusConfig] ?? statusConfig.ended;
  const accent = nameAccent(campaign.name);

  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className="campaign-card-big"
      style={{ minHeight: '10rem' }}
    >
      {/* Accent top bar */}
      <div
        style={{
          height: 3,
          background: `linear-gradient(90deg, ${accent}, transparent)`,
          position: 'relative',
          zIndex: 1,
        }}
      />

      {/* Content */}
      <div style={{ padding: '1.5rem 1.75rem', position: 'relative', zIndex: 1 }}>
        {/* Top row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: '0.875rem',
            gap: '0.75rem',
          }}
        >
          {/* Rune + name */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
            <span
              style={{
                fontSize: '1rem',
                color: accent,
                flexShrink: 0,
                animation: 'twinkle 3s ease-in-out infinite',
                display: 'block',
                lineHeight: 1,
              }}
            >
              ◈
            </span>
            <h3
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                fontWeight: 600,
                letterSpacing: '0.06em',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: 'var(--color-text)',
              }}
            >
              {campaign.name}
            </h3>
          </div>

          {/* Status badge */}
          <span
            className={status.cls}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.25rem 0.625rem',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.08em',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: '7px',
                animation:
                  campaign.status === 'active' ? 'twinkle 1.5s ease-in-out infinite' : 'none',
              }}
            >
              {status.icon}
            </span>
            {capitalize(campaign.status)}
          </span>
        </div>

        {/* Description */}
        {campaign.description ? (
          <p
            style={{
              marginBottom: '1.25rem',
              fontSize: '0.9rem',
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-body)',
              lineHeight: 1.6,
              fontStyle: 'italic',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {campaign.description}
          </p>
        ) : (
          <div style={{ marginBottom: '1.25rem', minHeight: '1.6rem' }} />
        )}

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.375rem',
              fontSize: '0.72rem',
              color: 'var(--color-text-dim)',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.05em',
            }}
          >
            <span style={{ fontSize: '9px', color: accent, opacity: 0.6 }}>⟡</span>
            Established {formatDate(campaign.createdAt)}
          </div>

          {/* Enter arrow */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.7rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.1em',
              color: accent,
              opacity: 0.6,
              transition: 'opacity 0.2s ease, gap 0.2s ease',
            }}
            className="campaign-card-enter"
          >
            Enter &nbsp;›
          </div>
        </div>
      </div>

      {/* Corner rune glyph — decorative */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          bottom: 12,
          right: 16,
          fontSize: '3rem',
          color: accent,
          opacity: 0.04,
          fontFamily: 'var(--font-display)',
          lineHeight: 1,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        ◈
      </div>
    </Link>
  );
}
