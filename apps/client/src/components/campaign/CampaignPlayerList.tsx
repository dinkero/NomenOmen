// ---------------------------------------------------------------------------
// CampaignPlayerList — list of players in a campaign — Milestone 1
//
// Phase-4 update: accepts optional `presence` array from sessionStore so each
// player row can show a live online/offline indicator dot.
// ---------------------------------------------------------------------------

import type { CampaignPlayer, PresenceEntry } from '../../types';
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
  /**
   * Live presence data from sessionStore.
   * When provided, each player row shows a green/grey online indicator.
   * When omitted or empty the indicator column is hidden.
   */
  presence?: PresenceEntry[];
}

/** Green dot when online, grey dot when offline. */
function OnlineDot({ isOnline }: { isOnline: boolean }) {
  return (
    <span
      title={isOnline ? 'Online' : 'Offline'}
      className={`inline-block h-2 w-2 flex-shrink-0 rounded-full ${
        isOnline ? 'bg-green-400' : 'bg-gray-600'
      }`}
    />
  );
}

export function CampaignPlayerList({
  players,
  currentUserId,
  dmUserId,
  onTransferDm,
  isTransferPending = false,
  presence = [],
}: CampaignPlayerListProps) {
  const isDm = currentUserId === dmUserId;
  const showPresence = presence.length > 0;

  // Build a set of online user IDs for O(1) lookup
  const onlineUserIds = new Set(presence.map((p) => p.userId));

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
            {showPresence && (
              <th className="w-6 px-3 py-2" aria-label="Online status" />
            )}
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
            const isOnline = onlineUserIds.has(p.userId);

            return (
              <tr
                key={`${p.campaignId}-${p.userId}`}
                className="border-b border-[var(--color-border)] last:border-0"
              >
                {showPresence && (
                  <td className="px-3 py-2">
                    <OnlineDot isOnline={isOnline} />
                  </td>
                )}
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
