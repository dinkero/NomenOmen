// ---------------------------------------------------------------------------
// CampaignPlayerList — list of players in a campaign — Milestone 1
// ---------------------------------------------------------------------------

import type { CampaignPlayer } from '../../types';
import { capitalize, formatDate } from '../../utils/format';

interface CampaignPlayerListProps {
  players: CampaignPlayer[];
  /** The current user's ID — used to determine DM actions availability. */
  currentUserId?: string;
  /** The campaign's current DM user ID — used to show DM controls. */
  dmUserId?: string;
  /** Called when the DM clicks "Transfer DM" for a player. */
  onTransferDm?: (userId: string, username: string) => void;
  /** Whether a DM transfer is currently pending. */
  isTransferPending?: boolean;
}

export function CampaignPlayerList({
  players,
  currentUserId,
  dmUserId,
  onTransferDm,
  isTransferPending = false,
}: CampaignPlayerListProps) {
  const isDm = currentUserId === dmUserId;

  if (players.length === 0) {
    return (
      <p className="text-sm text-[var(--color-text-muted)]">
        No players have joined yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-alt)]">
          <tr>
            <th className="px-4 py-2 font-medium">Player</th>
            <th className="px-4 py-2 font-medium">Character</th>
            <th className="px-4 py-2 font-medium">Role</th>
            <th className="px-4 py-2 font-medium">Joined</th>
            {isDm && onTransferDm && (
              <th className="px-4 py-2 font-medium">Actions</th>
            )}
          </tr>
        </thead>
        <tbody>
          {players.map((p) => {
            const isCurrentUser = p.userId === currentUserId;
            const isPlayerDm = p.userId === dmUserId;
            const displayName = p.username ?? p.userId.slice(0, 8);

            return (
              <tr
                key={`${p.campaignId}-${p.userId}`}
                className="border-b border-[var(--color-border)] last:border-0"
              >
                <td className="px-4 py-2 font-medium">
                  {displayName}
                  {isCurrentUser && (
                    <span className="ml-1.5 text-[10px] text-[var(--color-text-muted)]">
                      (you)
                    </span>
                  )}
                </td>
                <td className="px-4 py-2 text-sm text-[var(--color-text-muted)]">
                  {p.characterName ? (
                    <span className="font-medium text-[var(--color-text)]">{p.characterName}</span>
                  ) : (
                    <span className="italic opacity-50">None</span>
                  )}
                </td>
                <td className="px-4 py-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      p.role === 'dm'
                        ? 'bg-purple-900/50 text-purple-300'
                        : 'bg-blue-900/50 text-blue-300'
                    }`}
                  >
                    {capitalize(p.role)}
                  </span>
                </td>
                <td className="px-4 py-2 text-[var(--color-text-muted)]">
                  {formatDate(p.joinedAt)}
                </td>
                {isDm && onTransferDm && (
                  <td className="px-4 py-2">
                    {/* DM can transfer DM role to any non-DM, non-self player */}
                    {!isPlayerDm && !isCurrentUser && (
                      <button
                        onClick={() => onTransferDm(p.userId, displayName)}
                        disabled={isTransferPending}
                        className="rounded border border-purple-700/60 px-2 py-0.5 text-[10px] font-medium text-purple-400 transition hover:bg-purple-900/30 disabled:opacity-50"
                        title={`Transfer DM role to ${displayName}`}
                      >
                        {isTransferPending ? 'Transferring…' : 'Make DM'}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
