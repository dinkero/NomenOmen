// ---------------------------------------------------------------------------
// CampaignPlayerList — fantasy-styled player rows with presence dots
// ---------------------------------------------------------------------------

import type { CampaignPlayer, PresenceEntry } from '../../types';
import { capitalize, formatDate } from '../../utils/format';

interface CampaignPlayerListProps {
  players: CampaignPlayer[];
  currentUserId?: string;
  dmUserId?: string;
  onTransferDm?: (userId: string, username: string) => void;
  isTransferPending?: boolean;
  presence?: PresenceEntry[];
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
  const onlineUserIds = new Set(presence.map((p) => p.userId));

  if (players.length === 0) {
    return (
      <div style={{
        padding: '2rem', textAlign: 'center',
        border: '1px dashed rgba(124,92,191,0.2)', borderRadius: 10,
        background: 'rgba(124,92,191,0.02)',
      }}>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: '0.9rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
          No players have joined yet.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {players.map((p, i) => {
        const isCurrentUser = p.userId === currentUserId;
        const isPlayerDm = p.userId === dmUserId;
        const displayName = p.username ?? p.userId.slice(0, 8);
        const isOnline = onlineUserIds.has(p.userId);

        return (
          <div
            key={`${p.campaignId}-${p.userId}`}
            className="animate-reveal-up"
            style={{
              animationDelay: `${0.3 + i * 0.06}s`,
              display: 'flex', alignItems: 'center', gap: '1rem',
              background: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
              border: `1px solid ${isPlayerDm ? 'rgba(124,92,191,0.3)' : 'var(--color-border)'}`,
              borderRadius: 8, padding: '0.875rem 1.25rem',
              transition: 'border-color 0.2s ease',
            }}
          >
            {/* Online dot */}
            {showPresence && (
              <span title={isOnline ? 'Online' : 'Offline'} style={{
                width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                background: isOnline ? 'var(--color-success)' : 'rgba(74,85,104,0.5)',
                boxShadow: isOnline ? '0 0 6px var(--color-success)' : 'none',
                display: 'inline-block',
              }} />
            )}

            {/* Avatar circle */}
            <div style={{
              width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
              background: isPlayerDm ? 'rgba(124,92,191,0.15)' : 'rgba(201,168,76,0.08)',
              border: `1px solid ${isPlayerDm ? 'rgba(124,92,191,0.35)' : 'rgba(201,168,76,0.2)'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'var(--font-display)', fontSize: '0.9rem', fontWeight: 600,
              color: isPlayerDm ? 'var(--color-primary-hover)' : 'var(--color-gold)',
            }}>
              {displayName.charAt(0).toUpperCase()}
            </div>

            {/* Name + "you" */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.88rem', fontWeight: 600, letterSpacing: '0.04em', color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {displayName}
                </span>
                {isCurrentUser && (
                  <span style={{ fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', color: 'var(--color-text-dim)', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--color-border)', borderRadius: 999, padding: '0.05rem 0.45rem' }}>
                    you
                  </span>
                )}
              </div>
              {p.characterName ? (
                <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', fontFamily: 'var(--font-body)', fontStyle: 'italic', marginTop: '0.1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Playing {p.characterName}
                </p>
              ) : (
                <p style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)', fontFamily: 'var(--font-body)', fontStyle: 'italic', marginTop: '0.1rem' }}>
                  No character assigned
                </p>
              )}
            </div>

            {/* Role badge */}
            <span style={{
              flexShrink: 0,
              padding: '0.2rem 0.6rem', borderRadius: 999,
              fontSize: '0.65rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em',
              background: p.role === 'dm' ? 'rgba(124,92,191,0.15)' : 'rgba(61,107,191,0.12)',
              color: p.role === 'dm' ? 'var(--color-primary-hover)' : '#6b9ce0',
              border: `1px solid ${p.role === 'dm' ? 'rgba(124,92,191,0.3)' : 'rgba(61,107,191,0.25)'}`,
            }}>
              {p.role === 'dm' ? '◈ DM' : '⟡ ' + capitalize(p.role)}
            </span>

            {/* Joined date */}
            <span style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', fontFamily: 'var(--font-display)', letterSpacing: '0.04em', flexShrink: 0 }}>
              {formatDate(p.joinedAt)}
            </span>

            {/* Transfer DM action */}
            {isDm && onTransferDm && !isPlayerDm && !isCurrentUser && (
              <button
                onClick={() => onTransferDm(p.userId, displayName)}
                disabled={isTransferPending}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.68rem', padding: '0.3rem 0.7rem', whiteSpace: 'nowrap', borderColor: 'rgba(124,92,191,0.3)', color: 'var(--color-primary-hover)' }}
              >
                {isTransferPending ? '…' : 'Make DM'}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
