// ---------------------------------------------------------------------------
// CustomContentImportPage — DM-only page for 5etools JSON import — Milestone 5
// ---------------------------------------------------------------------------

import { useParams, useNavigate } from 'react-router';
import { useCampaign } from '../hooks/useCampaigns';
import { useAuthStore } from '../stores/authStore';
import { CustomContentImportPanel } from '../components/campaign/CustomContentImportPanel';

export function CustomContentImportPage() {
  const { id: campaignId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const { data: campaign, isLoading } = useCampaign(campaignId ?? '');

  if (!campaignId) return null;

  const isDm = campaign?.campaign?.dmUserId === currentUserId;

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
      </div>
    );
  }

  if (!isDm) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16">
        <span className="text-3xl">🔒</span>
        <p className="text-sm text-[var(--color-text-muted)]">
          Only the Dungeon Master can import custom content.
        </p>
        <button
          onClick={() => navigate(`/campaigns/${campaignId}`)}
          className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)]"
        >
          ← Back to campaign
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      {/* Back link */}
      <button
        onClick={() => navigate(`/campaigns/${campaignId}`)}
        className="mb-6 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] transition hover:text-[var(--color-text)]"
      >
        ← Back to {campaign?.campaign?.name ?? 'campaign'}
      </button>

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <CustomContentImportPanel campaignId={campaignId} />
      </div>

      {/* Info card */}
      <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          How to use
        </h3>
        <ol className="space-y-1.5 text-xs text-[var(--color-text-muted)]">
          <li>1. Visit <span className="text-[var(--color-primary)]">5e.tools</span> and navigate to the content you want.</li>
          <li>2. Use the Export / JSON feature to get the raw data.</li>
          <li>3. Select the content type above and paste the JSON.</li>
          <li>4. Click "Import from 5etools" — content is added to your campaign.</li>
          <li>5. All players connected to the session will be notified automatically.</li>
        </ol>
      </div>
    </div>
  );
}
