// ---------------------------------------------------------------------------
// CampaignCard — card display for a single campaign — Milestone 1
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Campaign } from '../../types';
import { formatDate, capitalize } from '../../utils/format';

interface CampaignCardProps {
  campaign: Campaign;
}

export function CampaignCard({ campaign }: CampaignCardProps) {
  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className="block rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition hover:border-[var(--color-primary)]"
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-base font-semibold">{campaign.name}</h3>
        <span
          className={`rounded px-2 py-0.5 text-xs font-medium ${
            campaign.status === 'active'
              ? 'bg-green-900/50 text-green-300'
              : campaign.status === 'paused'
                ? 'bg-yellow-900/50 text-yellow-300'
                : 'bg-gray-700/50 text-gray-300'
          }`}
        >
          {capitalize(campaign.status)}
        </span>
      </div>
      {campaign.description && (
        <p className="mb-2 line-clamp-2 text-sm text-[var(--color-text-muted)]">
          {campaign.description}
        </p>
      )}
      <div className="text-xs text-[var(--color-text-muted)]">
        Created {formatDate(campaign.createdAt)}
      </div>
    </Link>
  );
}
