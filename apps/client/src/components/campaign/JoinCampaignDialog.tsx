// ---------------------------------------------------------------------------
// JoinCampaignDialog — modal to join a campaign via invite code — Milestone 1
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { useJoinCampaign } from '../../hooks/useCampaigns';
import { ApiRequestError } from '../../services/api';

interface JoinCampaignDialogProps {
  open: boolean;
  onClose: () => void;
}

export function JoinCampaignDialog({
  open,
  onClose,
}: JoinCampaignDialogProps) {
  const joinMutation = useJoinCampaign();
  const [campaignId, setCampaignId] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignId.trim() || !inviteCode.trim()) return;

    try {
      await joinMutation.mutateAsync({
        campaignId: campaignId.trim(),
        input: { inviteCode: inviteCode.trim() },
      });
      setCampaignId('');
      setInviteCode('');
      onClose();
    } catch {
      // Error captured in mutation
    }
  };

  const serverMessage =
    joinMutation.error instanceof ApiRequestError
      ? joinMutation.error.message
      : joinMutation.error
        ? 'Failed to join campaign'
        : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <h2 className="mb-4 text-lg font-semibold">Join Campaign</h2>

        {serverMessage && (
          <div className="mb-4 rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
            {serverMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="join-campaign-id" className="text-sm font-medium">
              Campaign ID
            </label>
            <input
              id="join-campaign-id"
              type="text"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
              placeholder="Campaign UUID"
              required
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="join-invite-code" className="text-sm font-medium">
              Invite Code
            </label>
            <input
              id="join-invite-code"
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
              placeholder="Enter the invite code"
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--color-border)] px-4 py-2 text-sm transition hover:bg-[var(--color-surface-alt)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={joinMutation.isPending}
              className="rounded-md bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
            >
              {joinMutation.isPending ? 'Joining…' : 'Join'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
