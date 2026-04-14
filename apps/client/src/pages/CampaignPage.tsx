// ---------------------------------------------------------------------------
// CampaignPage — redesigned: fantasy-styled campaign detail page
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { CampaignDetailResponse } from '../types';
import {
  useCampaign,
  useDeleteCampaign,
  useTransferDm,
  useSetActiveMap,
  useAssignCharacter,
} from '../hooks/useCampaigns';
import { useMaps, useCreateMap, useDeleteMap, useUploadMapImage } from '../hooks/useMaps';
import { useCharacters } from '../hooks/useCharacters';
import { CampaignPlayerList } from '../components/campaign/CampaignPlayerList';
import { CharacterSelectCard } from '../components/character/CharacterSelectCard';
import { useAuthStore } from '../stores/authStore';
import { useCampaignLobby } from '../hooks/useCampaignLobby';
import { useSessionStore } from '../stores/sessionStore';
import { capitalize, formatDate } from '../utils/format';

// ── Rune loader ───────────────────────────────────────────────────────────────
function RuneLoader({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1.5rem 0' }}>
      <div style={{ position: 'relative', width: 24, height: 24, flexShrink: 0 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '1.5px solid var(--color-primary)',
            borderTopColor: 'transparent',
            animation: 'rune-spin 1s linear infinite',
          }}
        />
      </div>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '0.8rem',
          letterSpacing: '0.1em',
          color: 'var(--color-text-dim)',
        }}
      >
        {label}
      </span>
    </div>
  );
}

// ── Section divider ───────────────────────────────────────────────────────────
function SectionTitle({ icon, title, count }: { icon: string; title: string; count?: number }) {
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', marginBottom: '1.25rem' }}
    >
      <span
        style={{
          fontSize: '1rem',
          color: 'var(--color-gold)',
          animation: 'twinkle 3s ease-in-out infinite',
        }}
      >
        {icon}
      </span>
      <h2
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.05rem',
          fontWeight: 600,
          letterSpacing: '0.1em',
          color: 'var(--color-text)',
        }}
      >
        {title}
        {count !== undefined && (
          <span
            style={{
              marginLeft: '0.5rem',
              fontSize: '0.8rem',
              color: 'var(--color-text-dim)',
              fontWeight: 400,
            }}
          >
            ({count})
          </span>
        )}
      </h2>
      <div
        style={{
          flex: 1,
          height: 1,
          background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
        }}
      />
    </div>
  );
}

// ── Create Map Form ───────────────────────────────────────────────────────────
interface CreateMapFormProps {
  onSubmit: (name: string) => void;
  onCancel: () => void;
  isPending: boolean;
}
function CreateMapForm({ onSubmit, onCancel, isPending }: CreateMapFormProps) {
  const [name, setName] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSubmit(name.trim());
      }}
      style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Map name…"
        maxLength={80}
        required
        className="fantasy-input"
        style={{ flex: 1 }}
      />
      <button
        type="submit"
        disabled={isPending || !name.trim()}
        className="btn-fantasy"
        style={{ whiteSpace: 'nowrap' }}
      >
        {isPending ? 'Creating…' : 'Create'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="btn-fantasy-ghost"
        style={{ whiteSpace: 'nowrap' }}
      >
        Cancel
      </button>
    </form>
  );
}

// ── Invite Code ───────────────────────────────────────────────────────────────
function InviteCodeDisplay({ inviteCode, isDM }: { inviteCode: string; isDM: boolean }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(inviteCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        background:
          'linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
        border: '1px solid var(--color-border)',
        borderRadius: 10,
        padding: '1rem 1.5rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 1,
          background: 'linear-gradient(90deg, transparent, rgba(201,168,76,0.3), transparent)',
        }}
      />
      <span
        style={{
          fontSize: '0.65rem',
          fontFamily: 'var(--font-display)',
          letterSpacing: '0.2em',
          color: 'var(--color-text-dim)',
          textTransform: 'uppercase',
          flexShrink: 0,
        }}
      >
        {isDM ? 'Invite Code' : 'Your Code'}
      </span>
      <code
        style={{
          flex: 1,
          fontFamily: 'monospace',
          fontSize: '1.1rem',
          fontWeight: 700,
          letterSpacing: '0.25em',
          color: 'var(--color-gold)',
          background: 'rgba(201,168,76,0.06)',
          padding: '0.35rem 0.875rem',
          borderRadius: 6,
          border: '1px solid rgba(201,168,76,0.2)',
        }}
      >
        {inviteCode}
      </code>
      {isDM && (
        <button
          onClick={handleCopy}
          className={copied ? 'btn-fantasy' : 'btn-fantasy-ghost'}
          style={{ fontSize: '0.75rem', padding: '0.4rem 0.875rem', whiteSpace: 'nowrap' }}
        >
          {copied ? '✓ Copied' : 'Copy'}
        </button>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const campaignQuery = useCampaign(id!);
  const deleteMutation = useDeleteCampaign();
  const transferDmMutation = useTransferDm(id!);
  const setActiveMapMutation = useSetActiveMap(id!);
  const assignCharacterMutation = useAssignCharacter(id!);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const mapsQuery = useMaps(id!);
  const createMapMutation = useCreateMap(id!);
  const deleteMapMutation = useDeleteMap(id!);
  const [showCreateMap, setShowCreateMap] = useState(false);
  const uploadMapImageMutation = useUploadMapImage(id!);
  const [uploadingMapId, setUploadingMapId] = useState<string | null>(null);
  const [gridNotice, setGridNotice] = useState<{
    message: string;
    type: 'success' | 'info';
  } | null>(null);

  const charactersQuery = useCharacters();
  useCampaignLobby({ campaignId: id! });

  const storePlayers = useSessionStore((s) => s.players);
  const presence = useSessionStore((s) => s.presence);
  const storeActiveMapId = useSessionStore((s) => s.activeMapId);
  const sessionActive = useSessionStore((s) => s.sessionActive);

  useEffect(() => {
    if (storePlayers.length === 0) return;
    queryClient.setQueryData<CampaignDetailResponse>(['campaigns', id], (prev) => {
      if (!prev) return prev;
      return { ...prev, players: storePlayers };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storePlayers]);

  if (campaignQuery.isLoading) return <RuneLoader label="Loading campaign…" />;
  if (campaignQuery.error || !campaignQuery.data) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p
          style={{
            color: 'var(--color-danger)',
            fontFamily: 'var(--font-display)',
            marginBottom: '1rem',
          }}
        >
          ✕ &nbsp; Failed to load campaign.
        </p>
        <Link
          to="/"
          className="btn-fantasy-ghost"
          style={{ textDecoration: 'none', fontSize: '0.82rem' }}
        >
          ← Back to Hall
        </Link>
      </div>
    );
  }

  const { campaign, players } = campaignQuery.data;
  const isDM = campaign.dmUserId === currentUserId;
  const maps = mapsQuery.data ?? [];
  const sessionUrl = `/campaigns/${campaign.id}/session`;
  const activeMapId = storeActiveMapId ?? campaign.activeMapId;
  const myPlayer = players.find((p) => p.userId === currentUserId);

  const statusColors = {
    active: 'var(--color-success)',
    paused: 'var(--color-warning)',
    ended: 'var(--color-text-dim)',
  } as const;
  const statusColor =
    statusColors[campaign.status as keyof typeof statusColors] ?? statusColors.ended;

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this campaign?')) return;
    await deleteMutation.mutateAsync(campaign.id);
    navigate('/');
  };

  const handleCreateMap = (name: string) => {
    createMapMutation.mutate({ name }, { onSuccess: () => setShowCreateMap(false) });
  };

  const handleDeleteMap = (mapId: string, mapName: string) => {
    if (!confirm(`Delete map "${mapName}"? This cannot be undone.`)) return;
    deleteMapMutation.mutate(mapId);
  };

  const handleMapImageUpload = (mapId: string, file: File) => {
    setUploadingMapId(mapId);
    setGridNotice(null);
    uploadMapImageMutation.mutate(
      { mapId, file },
      {
        onSuccess: (data) => {
          const gd = data.gridDetection;
          if (gd) {
            const dims = `${gd.cellCountX}×${gd.cellCountY} cells at ${gd.cellPx}px`;
            setGridNotice({
              message:
                gd.source === 'filename'
                  ? `Grid read from filename: ${dims}.`
                  : gd.source === 'detection'
                    ? `Grid auto-detected: ${dims}.`
                    : `No grid lines detected — set to ${dims}.`,
              type: gd.source !== 'fallback' ? 'success' : 'info',
            });
          } else {
            setGridNotice({
              message: 'Grid not determined — open Grid Settings to align manually.',
              type: 'info',
            });
          }
          setTimeout(() => setGridNotice(null), 8000);
        },
        onSettled: () => setUploadingMapId(null),
      },
    );
  };

  const handleTransferDm = (newDmUserId: string, newDmUsername: string) => {
    if (!confirm(`Transfer DM role to ${newDmUsername}?`)) return;
    transferDmMutation.mutate(newDmUserId, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['campaigns', campaign.id] }),
    });
  };

  const handleCharacterSelect = (characterId: string) => {
    assignCharacterMutation.mutate({ characterId: characterId || null });
  };

  return (
    <div style={{ maxWidth: '72rem', margin: '0 auto' }}>
      {/* ── Campaign Header ───────────────────────────────────────────────── */}
      <div className="animate-reveal-up" style={{ marginBottom: '2.5rem' }}>
        {/* Back link */}
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            textDecoration: 'none',
            fontFamily: 'var(--font-display)',
            fontSize: '0.75rem',
            letterSpacing: '0.1em',
            color: 'var(--color-text-dim)',
            marginBottom: '1.25rem',
            transition: 'color 0.2s ease',
          }}
          className="back-link"
        >
          ← &nbsp; The Adventurer's Hall
        </Link>

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1.5rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            {/* Status + badges */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                marginBottom: '0.5rem',
              }}
            >
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.1em',
                  color: statusColor,
                  animation:
                    campaign.status === 'active' ? 'twinkle 2s ease-in-out infinite' : 'none',
                }}
              >
                {campaign.status === 'active' ? '◉' : campaign.status === 'paused' ? '◎' : '○'}
                &nbsp;{capitalize(campaign.status)}
              </span>
              {isDM && (
                <span
                  style={{
                    padding: '0.15rem 0.6rem',
                    borderRadius: 999,
                    fontSize: '0.65rem',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.1em',
                    background: 'rgba(124,92,191,0.15)',
                    color: 'var(--color-primary-hover)',
                    border: '1px solid rgba(124,92,191,0.3)',
                  }}
                >
                  ◈ Dungeon Master
                </span>
              )}
            </div>
            <h1
              className="text-shimmer-gold"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.5rem, 4vw, 2.25rem)',
                fontWeight: 700,
                letterSpacing: '0.1em',
                marginBottom: '0.5rem',
              }}
            >
              {campaign.name}
            </h1>
            {campaign.description && (
              <p
                style={{
                  fontFamily: 'var(--font-body)',
                  fontSize: '1rem',
                  color: 'var(--color-text-muted)',
                  fontStyle: 'italic',
                  maxWidth: '50ch',
                }}
              >
                {campaign.description}
              </p>
            )}
            <p
              style={{
                marginTop: '0.5rem',
                fontSize: '0.72rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.06em',
                color: 'var(--color-text-dim)',
              }}
            >
              <span style={{ marginRight: '0.75rem' }}>
                ⟡ Established {formatDate(campaign.createdAt)}
              </span>
              <span>◆ Leveling: {capitalize(campaign.levelingMode)}</span>
            </p>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', flexShrink: 0 }}>
            {isDM && (
              <button
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                className="btn-fantasy-ghost"
                style={{
                  fontSize: '0.78rem',
                  padding: '0.55rem 1.1rem',
                  borderColor: 'rgba(224,82,82,0.4)',
                  color: 'var(--color-danger)',
                }}
              >
                {deleteMutation.isPending ? 'Deleting…' : '✕ Delete'}
              </button>
            )}
          </div>
        </div>

        {/* Decorative divider */}
        <div
          style={{
            marginTop: '1.75rem',
            height: 1,
            background:
              'linear-gradient(90deg, transparent, var(--color-border-glow), rgba(201,168,76,0.3), var(--color-border-glow), transparent)',
          }}
        />
      </div>

      {/* ── Invite Code ───────────────────────────────────────────────────── */}
      <div className="animate-reveal-up delay-100" style={{ marginBottom: '1.5rem' }}>
        <InviteCodeDisplay inviteCode={campaign.inviteCode} isDM={isDM} />
      </div>

      {/* ── Session Card ──────────────────────────────────────────────────── */}
      <div className="animate-reveal-up delay-150" style={{ marginBottom: '2.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.5rem',
            background:
              'linear-gradient(135deg, var(--color-surface) 0%, rgba(124,92,191,0.06) 100%)',
            border: '1px solid rgba(124,92,191,0.3)',
            borderRadius: 12,
            padding: '1.5rem 2rem',
            position: 'relative',
            overflow: 'hidden',
            flexWrap: 'wrap',
          }}
        >
          <div
            aria-hidden
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 1,
              background: 'linear-gradient(90deg, transparent, rgba(124,92,191,0.5), transparent)',
            }}
          />
          <div
            aria-hidden
            style={{
              position: 'absolute',
              bottom: 8,
              right: 16,
              fontSize: '5rem',
              color: 'var(--color-primary)',
              opacity: 0.03,
              fontFamily: 'var(--font-display)',
              lineHeight: 1,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            ⚔
          </div>
          <div>
            <p
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '0.7rem',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: 'var(--color-text-dim)',
                marginBottom: '0.4rem',
              }}
            >
              {isDM ? 'Session Control' : 'Campaign Session'}
            </p>
            <p
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                fontWeight: 600,
                color: 'var(--color-text)',
                marginBottom: '0.25rem',
              }}
            >
              {activeMapId
                ? `Active: ${maps.find((m) => m.id === activeMapId)?.name ?? 'Map'}`
                : isDM
                  ? 'No active map selected'
                  : 'Awaiting Dungeon Master…'}
            </p>
            <p
              style={{
                fontSize: '0.8rem',
                color: 'var(--color-text-muted)',
                fontFamily: 'var(--font-body)',
                fontStyle: 'italic',
              }}
            >
              {isDM
                ? 'Select a map below then launch the virtual tabletop.'
                : sessionActive
                  ? 'The session is live — join the adventure!'
                  : activeMapId
                    ? 'Waiting for the DM to start the session…'
                    : 'The DM has not yet set an active map.'}
            </p>
            {!isDM && (
              <p
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  marginTop: '0.5rem',
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.1em',
                  color: sessionActive ? 'var(--color-success)' : 'var(--color-text-dim)',
                }}
              >
                <span style={{ fontSize: '0.5rem' }}>{sessionActive ? '◉' : '○'}</span>
                {sessionActive ? 'Session Active' : 'Session Not Started'}
              </p>
            )}
          </div>
          <Link
            to={sessionUrl}
            className={isDM || sessionActive ? 'btn-fantasy-lg' : 'btn-fantasy-ghost-lg'}
            style={{
              textDecoration: 'none',
              opacity: isDM || sessionActive ? 1 : 0.5,
              pointerEvents: isDM || sessionActive ? 'auto' : 'none',
              fontSize: '0.85rem',
              padding: '0.8rem 1.75rem',
              flexShrink: 0,
            }}
            onClick={!isDM && !sessionActive ? (e) => e.preventDefault() : undefined}
            aria-disabled={!isDM && !sessionActive}
          >
            <span style={{ fontSize: '0.9rem' }}>{isDM ? '▶' : '⟡'}</span>
            {isDM ? 'Start Session' : 'Join Session'}
          </Link>
        </div>
      </div>

      {/* ── Player Character Selector (non-DM) ────────────────────────────── */}
      {!isDM && (
        <div className="animate-reveal-up delay-200" style={{ marginBottom: '2.5rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.875rem',
              marginBottom: '1.25rem',
            }}
          >
            <span
              style={{
                fontSize: '1rem',
                color: 'var(--color-gold)',
                animation: 'twinkle 3s ease-in-out infinite',
              }}
            >
              ✦
            </span>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                fontWeight: 600,
                letterSpacing: '0.1em',
                color: 'var(--color-text)',
              }}
            >
              Your Champion
            </h2>
            <div
              style={{
                flex: 1,
                height: 1,
                background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
              }}
            />
            {/* Status indicator */}
            {assignCharacterMutation.isPending && (
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.06em',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    border: '1.5px solid var(--color-primary)',
                    borderTopColor: 'transparent',
                    display: 'inline-block',
                    animation: 'rune-spin 0.8s linear infinite',
                  }}
                />
                Saving…
              </span>
            )}
            {myPlayer?.characterId && !assignCharacterMutation.isPending && (
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-success)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.06em',
                }}
              >
                ✓ Champion set
              </span>
            )}
          </div>

          {charactersQuery.isLoading ? (
            <RuneLoader label="Loading characters…" />
          ) : (charactersQuery.data?.characters?.length ?? 0) === 0 ? (
            <div
              style={{
                padding: '2.5rem',
                textAlign: 'center',
                border: '1px dashed rgba(124,92,191,0.2)',
                borderRadius: 10,
                background: 'rgba(124,92,191,0.02)',
              }}
            >
              <div style={{ fontSize: '2rem', marginBottom: '0.75rem', opacity: 0.3 }}>⚔</div>
              <p
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.05em',
                  marginBottom: '1.25rem',
                }}
              >
                No characters found. Forge your hero first.
              </p>
              <Link
                to="/characters/new"
                className="btn-fantasy"
                style={{ textDecoration: 'none', fontSize: '0.82rem' }}
              >
                Create Character
              </Link>
            </div>
          ) : (
            <>
              <p
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--color-text-dim)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.06em',
                  marginBottom: '1rem',
                }}
              >
                Select the hero you will bring into this campaign. Click a card to choose — click
                again to deselect.
              </p>
              <div
                role="radiogroup"
                aria-label="Choose your character"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                  gap: '1.25rem',
                }}
              >
                {(charactersQuery.data?.characters ?? []).map((c) => (
                  <CharacterSelectCard
                    key={c.id}
                    character={c}
                    selected={myPlayer?.characterId === c.id}
                    onSelect={handleCharacterSelect}
                    disabled={assignCharacterMutation.isPending}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Maps Section (DM only) ────────────────────────────────────────── */}
      {isDM && (
        <section className="animate-reveal-up delay-200" style={{ marginBottom: '2.5rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.875rem',
              marginBottom: '1.25rem',
            }}
          >
            <span
              style={{
                fontSize: '1rem',
                color: 'var(--color-gold)',
                animation: 'twinkle 3s ease-in-out infinite',
              }}
            >
              ⬡
            </span>
            <h2
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.05rem',
                fontWeight: 600,
                letterSpacing: '0.1em',
              }}
            >
              Maps
              {!mapsQuery.isLoading && (
                <span
                  style={{
                    marginLeft: '0.5rem',
                    fontSize: '0.8rem',
                    color: 'var(--color-text-dim)',
                    fontWeight: 400,
                  }}
                >
                  ({maps.length})
                </span>
              )}
            </h2>
            <div
              style={{
                flex: 1,
                height: 1,
                background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
              }}
            />
            {!showCreateMap && (
              <button
                onClick={() => setShowCreateMap(true)}
                className="btn-fantasy"
                style={{ fontSize: '0.78rem', padding: '0.5rem 1.1rem' }}
              >
                + New Map
              </button>
            )}
          </div>

          {/* Inline create form */}
          {showCreateMap && (
            <div
              style={{
                marginBottom: '1.25rem',
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 10,
                padding: '1.25rem 1.5rem',
              }}
            >
              <p
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.78rem',
                  letterSpacing: '0.1em',
                  color: 'var(--color-text-dim)',
                  marginBottom: '0.75rem',
                  textTransform: 'uppercase',
                }}
              >
                New Map
              </p>
              <CreateMapForm
                onSubmit={handleCreateMap}
                onCancel={() => setShowCreateMap(false)}
                isPending={createMapMutation.isPending}
              />
              {createMapMutation.isError && (
                <p
                  style={{ marginTop: '0.5rem', fontSize: '0.78rem', color: 'var(--color-danger)' }}
                >
                  Failed to create map.
                </p>
              )}
            </div>
          )}

          {/* Grid notice */}
          {gridNotice && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                borderRadius: 8,
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                background:
                  gridNotice.type === 'success' ? 'rgba(61,184,122,0.08)' : 'rgba(224,160,48,0.08)',
                border: `1px solid ${gridNotice.type === 'success' ? 'rgba(61,184,122,0.3)' : 'rgba(224,160,48,0.3)'}`,
                color:
                  gridNotice.type === 'success' ? 'var(--color-success)' : 'var(--color-warning)',
                fontSize: '0.82rem',
                fontFamily: 'var(--font-body)',
              }}
            >
              <span style={{ flexShrink: 0 }}>{gridNotice.type === 'success' ? '✓' : 'ℹ'}</span>
              <span style={{ flex: 1 }}>{gridNotice.message}</span>
              <button
                onClick={() => setGridNotice(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  opacity: 0.6,
                  color: 'inherit',
                  fontSize: '0.85rem',
                }}
              >
                ✕
              </button>
            </div>
          )}

          {mapsQuery.error && (
            <p style={{ color: 'var(--color-danger)', fontSize: '0.82rem' }}>
              Failed to load maps.
            </p>
          )}

          {/* Empty state */}
          {!mapsQuery.isLoading && maps.length === 0 && !showCreateMap && (
            <div
              style={{
                padding: '2.5rem',
                textAlign: 'center',
                border: '1px dashed rgba(124,92,191,0.2)',
                borderRadius: 10,
                background: 'rgba(124,92,191,0.02)',
              }}
            >
              <div style={{ fontSize: '2rem', marginBottom: '0.75rem', opacity: 0.3 }}>🗺</div>
              <p
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.05em',
                  marginBottom: '1.25rem',
                }}
              >
                No maps yet. Create your first realm.
              </p>
              <button
                onClick={() => setShowCreateMap(true)}
                className="btn-fantasy"
                style={{ fontSize: '0.82rem' }}
              >
                Create Map
              </button>
            </div>
          )}

          {/* Maps grid */}
          {maps.length > 0 && (
            <div
              style={{
                display: 'grid',
                gap: '1rem',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              }}
            >
              {maps.map((map) => {
                const isActive = activeMapId === map.id;
                const isSetting = setActiveMapMutation.isPending;
                return (
                  <div
                    key={map.id}
                    style={{
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: 'var(--color-surface)',
                      border: `1px solid ${isActive ? 'rgba(124,92,191,0.6)' : 'var(--color-border)'}`,
                      boxShadow: isActive ? '0 0 20px rgba(124,92,191,0.15)' : 'none',
                      transition: 'border-color 0.3s ease, box-shadow 0.3s ease',
                      position: 'relative',
                    }}
                    className="map-card"
                  >
                    {isActive && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          zIndex: 10,
                          borderRadius: 999,
                          background: 'var(--color-primary)',
                          padding: '0.15rem 0.6rem',
                          fontSize: '0.62rem',
                          fontFamily: 'var(--font-display)',
                          letterSpacing: '0.1em',
                          color: '#fff',
                          boxShadow: '0 0 10px rgba(124,92,191,0.5)',
                        }}
                      >
                        ◉ Active
                      </div>
                    )}
                    {/* Thumbnail */}
                    <div
                      style={{
                        position: 'relative',
                        height: 120,
                        background: 'var(--color-surface-alt)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '2.5rem',
                        color: 'var(--color-text-muted)',
                        overflow: 'hidden',
                      }}
                    >
                      {map.imageUrl ? (
                        <img
                          src={map.imageUrl}
                          alt={map.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ opacity: 0.3 }}>🗺</span>
                      )}
                      {uploadingMapId === map.id ? (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.25rem',
                            background: 'rgba(0,0,0,0.65)',
                            color: '#fff',
                          }}
                        >
                          <div
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: '50%',
                              border: '2px solid #fff',
                              borderTopColor: 'transparent',
                              animation: 'rune-spin 0.8s linear infinite',
                            }}
                          />
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontFamily: 'var(--font-display)',
                              letterSpacing: '0.1em',
                            }}
                          >
                            Uploading…
                          </span>
                        </div>
                      ) : (
                        <label
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.25rem',
                            background: 'rgba(0,0,0,0)',
                            color: 'transparent',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                          className="map-upload-label"
                        >
                          <span style={{ fontSize: '1.25rem' }}>📷</span>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontFamily: 'var(--font-display)',
                              letterSpacing: '0.1em',
                            }}
                          >
                            Upload Image
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              handleMapImageUpload(map.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                    {/* Info */}
                    <div style={{ padding: '0.875rem 1rem' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          marginBottom: '0.75rem',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <p
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: '0.9rem',
                              fontWeight: 600,
                              letterSpacing: '0.05em',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {map.name}
                          </p>
                          <p
                            style={{
                              fontSize: '0.68rem',
                              color: 'var(--color-text-dim)',
                              fontFamily: 'var(--font-display)',
                              letterSpacing: '0.05em',
                              marginTop: '0.15rem',
                            }}
                          >
                            {map.gridWidth}×{map.gridHeight} · {map.gridType}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteMap(map.id, map.name)}
                          disabled={deleteMapMutation.isPending}
                          title="Delete map"
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--color-text-dim)',
                            fontSize: '0.75rem',
                            padding: '0.2rem',
                            transition: 'color 0.2s ease',
                            flexShrink: 0,
                          }}
                          className="delete-btn"
                        >
                          ✕
                        </button>
                      </div>
                      {isActive ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.4rem',
                            borderRadius: 6,
                            border: '1px solid rgba(124,92,191,0.4)',
                            padding: '0.45rem',
                            fontSize: '0.75rem',
                            fontFamily: 'var(--font-display)',
                            letterSpacing: '0.08em',
                            color: 'var(--color-primary-hover)',
                          }}
                        >
                          ✓ &nbsp;Active Map
                        </div>
                      ) : (
                        <button
                          onClick={() => setActiveMapMutation.mutate(map.id)}
                          disabled={isSetting}
                          className="btn-fantasy-ghost"
                          style={{
                            width: '100%',
                            fontSize: '0.75rem',
                            padding: '0.45rem',
                            justifyContent: 'center',
                          }}
                        >
                          {isSetting ? 'Setting…' : '▶ Set as Active'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── Player List ───────────────────────────────────────────────────── */}
      <section className="animate-reveal-up delay-300" style={{ marginBottom: '2.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.875rem',
            marginBottom: '1.25rem',
          }}
        >
          <span
            style={{
              fontSize: '1rem',
              color: 'var(--color-gold)',
              animation: 'twinkle 3s ease-in-out infinite',
            }}
          >
            ⊕
          </span>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.05rem',
              fontWeight: 600,
              letterSpacing: '0.1em',
            }}
          >
            Players{' '}
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-dim)', fontWeight: 400 }}>
              ({players.length})
            </span>
          </h2>
          {presence.length > 0 && (
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.7rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.08em',
                color: 'var(--color-success)',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--color-success)',
                  boxShadow: '0 0 6px var(--color-success)',
                  display: 'inline-block',
                }}
              />
              {presence.length} online
            </span>
          )}
          <div
            style={{
              flex: 1,
              height: 1,
              background: 'linear-gradient(90deg, var(--color-border-glow), transparent)',
            }}
          />
        </div>
        {transferDmMutation.isError && (
          <p
            style={{
              marginBottom: '0.75rem',
              fontSize: '0.78rem',
              color: 'var(--color-danger)',
              fontFamily: 'var(--font-display)',
            }}
          >
            ✕ Failed to transfer DM role.
          </p>
        )}
        <CampaignPlayerList
          players={players}
          currentUserId={currentUserId}
          dmUserId={campaign.dmUserId}
          onTransferDm={isDM ? handleTransferDm : undefined}
          isTransferPending={transferDmMutation.isPending}
          presence={presence}
        />
      </section>
    </div>
  );
}
