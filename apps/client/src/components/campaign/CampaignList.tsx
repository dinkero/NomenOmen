// ---------------------------------------------------------------------------
// CampaignList — redesigned: animated grid with large empty state
// ---------------------------------------------------------------------------

import type { Campaign } from '../../types';
import { CampaignCard } from './CampaignCard';

interface CampaignListProps {
  campaigns: Campaign[];
}

export function CampaignList({ campaigns }: CampaignListProps) {
  if (campaigns.length === 0) {
    return (
      <div
        className="animate-reveal-up"
        style={{
          padding: '3.5rem 2rem',
          textAlign: 'center',
          border: '1px dashed rgba(124,92,191,0.2)',
          borderRadius: '12px',
          background: 'rgba(124,92,191,0.02)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Corner marks */}
        {[
          { top: 10, left: 10 },
          { top: 10, right: 10 },
          { bottom: 10, left: 10 },
          { bottom: 10, right: 10 },
        ].map((pos, i) => (
          <span
            key={i}
            aria-hidden
            style={{
              position: 'absolute',
              width: 10,
              height: 10,
              border: '1px solid rgba(124,92,191,0.25)',
              borderRadius: 1,
              ...pos,
            }}
          />
        ))}

        <div
          style={{
            position: 'relative',
            width: 64,
            height: 64,
            margin: '0 auto 1.5rem',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px solid rgba(124,92,191,0.2)',
              animation: 'rune-spin 14s linear infinite',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 8,
              borderRadius: '50%',
              border: '1px dashed rgba(201,168,76,0.15)',
              animation: 'rune-spin 9s linear infinite reverse',
            }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              color: 'var(--color-primary)',
              opacity: 0.4,
            }}
          >
            ◈
          </div>
        </div>

        <p
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.9rem',
            letterSpacing: '0.07em',
            color: 'var(--color-text-muted)',
            marginBottom: '0.5rem',
          }}
        >
          No quests yet
        </p>
        <p
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: '0.95rem',
            color: 'var(--color-text-dim)',
            fontStyle: 'italic',
            marginBottom: 0,
          }}
        >
          Forge a campaign or answer the call with an invite code
        </p>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gap: '1.25rem',
        gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
      }}
    >
      {campaigns.map((c, i) => (
        <div
          key={c.id}
          className="animate-reveal-up"
          style={{ animationDelay: `${0.4 + i * 0.08}s` }}
        >
          <CampaignCard campaign={c} />
        </div>
      ))}
    </div>
  );
}
