// ---------------------------------------------------------------------------
// CampaignPlayerList — list of players in a campaign — Milestone 1
// ---------------------------------------------------------------------------

import type { CampaignPlayer } from '../../types';
import { capitalize, formatDate } from '../../utils/format';

// Extended type that includes username from the joined query
interface PlayerWithUsername extends CampaignPlayer {
  username?: string;
  email?: string;
}

interface CampaignPlayerListProps {
  players: PlayerWithUsername[];
}

export function CampaignPlayerList({ players }: CampaignPlayerListProps) {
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
            <th className="px-4 py-2 font-medium">Role</th>
            <th className="px-4 py-2 font-medium">Joined</th>
          </tr>
        </thead>
        <tbody>
          {players.map((p) => (
            <tr
              key={`${p.campaignId}-${p.userId}`}
              className="border-b border-[var(--color-border)] last:border-0"
            >
              <td className="px-4 py-2">
                <div className="flex flex-col">
                  <span className="font-medium">
                    {p.username ?? `User ${p.userId.slice(0, 6)}`}
                  </span>
                  {p.email && (
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {p.email}
                    </span>
                  )}
                </div>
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
