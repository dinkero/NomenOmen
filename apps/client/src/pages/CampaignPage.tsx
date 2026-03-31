// ---------------------------------------------------------------------------
// CampaignPage — campaign detail with player list — Milestone 1
// ---------------------------------------------------------------------------

import { useParams, useNavigate, Link } from 'react-router';
import { useCampaign, useDeleteCampaign } from '../hooks/useCampaigns';
import { CampaignPlayerList } from '../components/campaign/CampaignPlayerList';
import { useAuthStore } from '../stores/authStore';
import { capitalize, formatDate } from '../utils/format';

export function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const campaignQuery = useCampaign(id!);
  const deleteMutation = useDeleteCampaign();
  const currentUserId = useAuthStore((s) => s.user?.id);

  if (campaignQuery.isLoading) {
    return <p className="text-sm text-[var(--color-text-muted)]">Loading…</p>;
  }

  if (campaignQuery.error || !campaignQuery.data) {
    return (
      <p className="text-sm text-red-400">
        Failed to load campaign.{' '}
        <Link to="/" className="underline">
          Back to dashboard
        </Link>
      </p>
    );
  }

  const { campaign, players } = campaignQuery.data;
  const isDM = campaign.dmUserId === currentUserId;

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this campaign?')) return;
    await deleteMutation.mutateAsync(campaign.id);
    navigate('/');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{campaign.name}</h1>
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
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">
              {campaign.description}
            </p>
          )}
          <div className="mt-2 text-xs text-[var(--color-text-muted)]">
            Created {formatDate(campaign.createdAt)} · Leveling:{' '}
            {capitalize(campaign.levelingMode)}
          </div>
        </div>

        <div className="flex gap-2">
          <Link
            to="/"
            className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
          >
            ← Back
          </Link>
          {isDM && (
            <button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--color-danger-hover)] disabled:opacity-50"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      </div>

      {/* Invite code */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <span className="text-sm text-[var(--color-text-muted)]">
          Invite Code:{' '}
        </span>
        <code className="rounded bg-[var(--color-surface-alt)] px-2 py-1 font-mono text-sm text-[var(--color-primary)]">
          {campaign.inviteCode}
        </code>
      </div>

      {/* Player list */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">
          Players ({players.length})
        </h2>
        <CampaignPlayerList players={players} />
      </div>
    </div>
  );
}
