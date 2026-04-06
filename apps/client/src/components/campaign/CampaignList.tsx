// ---------------------------------------------------------------------------
// CampaignList — grid of campaign cards — Milestone 1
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
        style={{
          padding: '1.5rem',
          textAlign: 'center',
          border: '1px dashed var(--color-border)',
          borderRadius: '8px',
          background: 'rgba(124,92,191,0.03)',
        }}
      >
        <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem', opacity: 0.4 }}>◈</div>
        <p
          style={{
            fontSize: '0.82rem',
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.05em',
          }}
        >
          No quests yet. Forge a campaign or answer the call with an invite.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {campaigns.map((c) => (
        <CampaignCard key={c.id} campaign={c} />
      ))}
    </div>
  );
}
