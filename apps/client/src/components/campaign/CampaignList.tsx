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
      <p className="text-sm text-[var(--color-text-muted)]">
        No campaigns yet. Create one or join with an invite code!
      </p>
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
