// ---------------------------------------------------------------------------
// CampaignCard — fantasy-styled campaign card
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Campaign } from '../../types';
import { formatDate, capitalize } from '../../utils/format';

interface CampaignCardProps {
  campaign: Campaign;
}

const statusConfig = {
  active: { cls: 'badge-active', icon: '◉' },
  paused: { cls: 'badge-paused', icon: '◎' },
  ended: { cls: 'badge-ended', icon: '○' },
} as const;

export function CampaignCard({ campaign }: CampaignCardProps) {
  const status = statusConfig[campaign.status as keyof typeof statusConfig] ?? statusConfig.ended;

  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className="fantasy-card"
      style={{
        display: 'block',
        padding: '1rem 1.125rem',
        textDecoration: 'none',
        color: 'inherit',
      }}
    >
      {/* Top row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginBottom: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <span
            style={{
              fontSize: '10px',
              color: 'var(--color-gold)',
              flexShrink: 0,
              animation: 'twinkle 3s ease-in-out infinite',
            }}
          >
            ◈
          </span>
          <h3
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '0.95rem',
              fontWeight: 600,
              letterSpacing: '0.05em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {campaign.name}
          </h3>
        </div>
        <span
          className={status.cls}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            padding: '0.2rem 0.5rem',
            borderRadius: '4px',
            fontSize: '0.68rem',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.08em',
            flexShrink: 0,
            marginLeft: '0.5rem',
          }}
        >
          <span style={{ fontSize: '8px' }}>{status.icon}</span>
          {capitalize(campaign.status)}
        </span>
      </div>

      {/* Description */}
      {campaign.description && (
        <p
          style={{
            marginBottom: '0.625rem',
            fontSize: '0.82rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-body)',
            lineHeight: 1.5,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {campaign.description}
        </p>
      )}

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.375rem',
          fontSize: '0.7rem',
          color: 'var(--color-text-dim)',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.04em',
        }}
      >
        <span style={{ fontSize: '8px' }}>⟡</span>
        <span>Established {formatDate(campaign.createdAt)}</span>
      </div>
    </Link>
  );
}
