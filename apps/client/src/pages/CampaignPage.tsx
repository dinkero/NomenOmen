// ---------------------------------------------------------------------------
// CampaignPage — redesigned: fantasy-styled campaign detail page
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef } from 'react';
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
import { importCustomContent } from '../services/custom-content.service';
import { useSrdMonsters, useSrdItems } from '../hooks/useSrd';
import type { SrdMonster, SrdItem } from '../types';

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

// ── Create Map Modal ─────────────────────────────────────────────────────────
interface CreateMapModalProps {
  onSubmit: (name: string) => void;
  onCancel: () => void;
  isPending: boolean;
  isError: boolean;
}
function CreateMapModal({ onSubmit, onCancel, isPending, isError }: CreateMapModalProps) {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus input on mount
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Close on Escape
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPending) onCancel();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isPending, onCancel]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === backdropRef.current && !isPending) onCancel();
  };

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="create-map-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create new map"
    >
      <div className="create-map-modal">
        {/* Header */}
        <div className="create-map-modal__header">
          <div className="create-map-modal__icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
              <line x1="9" y1="3" x2="9" y2="18" />
              <line x1="15" y1="6" x2="15" y2="21" />
            </svg>
          </div>
          <div>
            <h3 className="create-map-modal__title">New Map</h3>
            <p className="create-map-modal__subtitle">Name your realm before entering</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="create-map-modal__close"
            aria-label="Close"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Divider */}
        <div className="create-map-modal__divider" />

        {/* Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onSubmit(name.trim());
          }}
          className="create-map-modal__body"
        >
          <label className="create-map-modal__label" htmlFor="map-name-input">
            Map Name
          </label>
          <input
            ref={inputRef}
            id="map-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. The Forgotten Dungeon…"
            maxLength={80}
            required
            className="fantasy-input create-map-modal__input"
            autoComplete="off"
          />
          {isError && (
            <p className="create-map-modal__error">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
              Failed to create map. Please try again.
            </p>
          )}

          {/* Footer */}
          <div className="create-map-modal__footer">
            <button
              type="button"
              onClick={onCancel}
              disabled={isPending}
              className="btn-fantasy-ghost create-map-modal__btn-cancel"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !name.trim()}
              className="btn-fantasy create-map-modal__btn-submit"
            >
              {isPending ? (
                <span className="create-map-modal__spinner-wrap">
                  <span className="create-map-modal__spinner" />
                  Creating…
                </span>
              ) : (
                'Create Map'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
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

  // Bestiary browser state
  const [bestiarySearch, setBestiarySearch] = useState('');
  const [bestiaryCrFilter, setBestiaryCrFilter] = useState('');
  const [bestiaryTypeFilter, setBestiaryTypeFilter] = useState('');
  const [selectedMonster, setSelectedMonster] = useState<SrdMonster | null>(null);
  const bestiaryQuery = useSrdMonsters({
    search: bestiarySearch || undefined,
    cr: bestiaryCrFilter || undefined,
    type: bestiaryTypeFilter || undefined,
    limit: 50,
  });

  // Items browser state
  const [itemSearch, setItemSearch] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState('');
  const [itemRarityFilter, setItemRarityFilter] = useState('');
  const [selectedItem, setSelectedItem] = useState<SrdItem | null>(null);
  const itemsQuery = useSrdItems({
    search: itemSearch || undefined,
    type: itemTypeFilter || undefined,
    rarity: itemRarityFilter || undefined,
    limit: 50,
  });

  // Import content state
  const [importType, setImportType] = useState<'monster' | 'item'>('monster');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ type: string; count: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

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

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const text = await importFile.text();
      const data = JSON.parse(text);
      const result = await importCustomContent({
        type: importType,
        campaignId: campaign.id,
        data,
      });
      setImportResult(result);
      setImportFile(null);
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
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
          </div>

          {/* Create Map Modal */}
          {showCreateMap && (
            <CreateMapModal
              onSubmit={handleCreateMap}
              onCancel={() => setShowCreateMap(false)}
              isPending={createMapMutation.isPending}
              isError={createMapMutation.isError}
            />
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

          {/* Empty state — shows add-map tile only */}
          {!mapsQuery.isLoading && maps.length === 0 && (
            <div className="maps-grid">
              <button
                onClick={() => setShowCreateMap(true)}
                className="map-add-tile"
                aria-label="Create new map"
              >
                <div className="map-add-tile__inner">
                  <div className="map-add-tile__icon">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                      <line x1="9" y1="3" x2="9" y2="18" />
                      <line x1="15" y1="6" x2="15" y2="21" />
                    </svg>
                    <div className="map-add-tile__plus">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                        <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </div>
                  </div>
                  <p className="map-add-tile__label">New Map</p>
                  <p className="map-add-tile__hint">Create your first realm</p>
                </div>
              </button>
            </div>
          )}

          {/* Maps grid — with add-tile appended */}
          {maps.length > 0 && (
            <div className="maps-grid">
              {maps.map((map) => {
                const isActive = activeMapId === map.id;
                const isSetting = setActiveMapMutation.isPending;
                return (
                  <div
                    key={map.id}
                    className={`map-card map-card--v2${isActive ? ' map-card--active' : ''}`}
                  >
                    {/* Active badge */}
                    {isActive && (
                      <div className="map-card__active-badge">
                        <span className="map-card__active-dot" />
                        Active
                      </div>
                    )}

                    {/* Thumbnail */}
                    <div className="map-card__thumb">
                      {map.imageUrl ? (
                        <img
                          src={map.imageUrl}
                          alt={map.name}
                          className="map-card__thumb-img"
                        />
                      ) : (
                        <div className="map-card__thumb-placeholder">
                          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity="0.25">
                            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                            <line x1="9" y1="3" x2="9" y2="18" />
                            <line x1="15" y1="6" x2="15" y2="21" />
                          </svg>
                        </div>
                      )}

                      {/* Upload overlay */}
                      {uploadingMapId === map.id ? (
                        <div className="map-card__upload-spinner">
                          <div className="map-card__spinner" />
                          <span>Uploading…</span>
                        </div>
                      ) : (
                        <label className="map-card__upload-overlay map-upload-label" title="Upload map image">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                          </svg>
                          <span>Upload</span>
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
                    <div className="map-card__body">
                      <div className="map-card__name-row">
                        <div className="map-card__name-col">
                          <p className="map-card__name">{map.name}</p>
                          <p className="map-card__meta">
                            {map.gridWidth}×{map.gridHeight}
                            <span className="map-card__meta-dot">·</span>
                            {map.gridType}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteMap(map.id, map.name)}
                          disabled={deleteMapMutation.isPending}
                          title="Delete map"
                          className="map-card__delete delete-btn"
                          aria-label={`Delete ${map.name}`}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </div>

                      {isActive ? (
                        <div className="map-card__active-indicator">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
                          Active Map
                        </div>
                      ) : (
                        <button
                          onClick={() => setActiveMapMutation.mutate(map.id)}
                          disabled={isSetting}
                          className="btn-fantasy-ghost map-card__set-active-btn"
                        >
                          {isSetting ? 'Setting…' : 'Set as Active'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add map tile — always visible in grid */}
              <button
                onClick={() => setShowCreateMap(true)}
                className="map-add-tile"
                aria-label="Create new map"
              >
                <div className="map-add-tile__inner">
                  <div className="map-add-tile__icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                      <line x1="9" y1="3" x2="9" y2="18" />
                      <line x1="15" y1="6" x2="15" y2="21" />
                    </svg>
                    <div className="map-add-tile__plus">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                        <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                      </svg>
                    </div>
                  </div>
                  <p className="map-add-tile__label">New Map</p>
                </div>
              </button>
            </div>
          )}
        </section>
      )}

      {/* ── Import Content (DM only) ──────────────────────────────────────── */}
      {isDM && (
        <section className="animate-reveal-up delay-250" style={{ marginBottom: '2.5rem' }}>
          <SectionTitle icon="⬡" title="Import 5etools Content" />

          <div
            style={{
              background: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: '1.5rem 2rem',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Top glow line */}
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

            {/* Type selector */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label
                style={{
                  display: 'block',
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.72rem',
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-dim)',
                  marginBottom: '0.5rem',
                }}
              >
                Content Type
              </label>
              <select
                value={importType}
                onChange={(e) => setImportType(e.target.value as 'monster' | 'item')}
                className="fantasy-input"
                style={{
                  width: '100%',
                  maxWidth: '20rem',
                  padding: '0.5rem 0.75rem',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                <option value="monster">Bestiary (Monsters)</option>
                <option value="item">Shop Items</option>
              </select>
            </div>

            {/* File upload area */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.75rem',
                  padding: '2rem',
                  border: `2px dashed ${importFile ? 'var(--color-gold)' : 'rgba(124,92,191,0.25)'}`,
                  borderRadius: 10,
                  background: importFile ? 'rgba(201,168,76,0.04)' : 'rgba(124,92,191,0.02)',
                  cursor: 'pointer',
                  transition: 'border-color 0.2s ease, background 0.2s ease',
                }}
              >
                {importFile ? (
                  <>
                    <span style={{ fontSize: '1.5rem', opacity: 0.6 }}>📄</span>
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.85rem',
                        color: 'var(--color-gold)',
                        letterSpacing: '0.05em',
                      }}
                    >
                      {importFile.name}
                    </span>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--color-text-dim)',
                        fontFamily: 'var(--font-display)',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {(importFile.size / 1024).toFixed(1)} KB — Click to change
                    </span>
                  </>
                ) : (
                  <>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.85rem',
                        color: 'var(--color-text-muted)',
                        letterSpacing: '0.05em',
                      }}
                    >
                      Drop a 5etools JSON file or click to browse
                    </span>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--color-text-dim)',
                        fontFamily: 'var(--font-display)',
                        letterSpacing: '0.06em',
                      }}
                    >
                      Accepts .json files
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setImportFile(file);
                      setImportResult(null);
                      setImportError(null);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {/* Import button */}
            <button
              onClick={handleImport}
              disabled={!importFile || importing}
              className="btn-fantasy"
              style={{
                fontSize: '0.82rem',
                padding: '0.6rem 1.5rem',
                opacity: !importFile || importing ? 0.5 : 1,
              }}
            >
              {importing ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      border: '1.5px solid currentColor',
                      borderTopColor: 'transparent',
                      display: 'inline-block',
                      animation: 'rune-spin 0.8s linear infinite',
                    }}
                  />
                  Importing…
                </span>
              ) : (
                'Import Content'
              )}
            </button>

            {/* Result message */}
            {importResult && (
              <div
                style={{
                  marginTop: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem 1rem',
                  borderRadius: 8,
                  background: 'rgba(61,184,122,0.08)',
                  border: '1px solid rgba(61,184,122,0.3)',
                  color: 'var(--color-success)',
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                <span>✓</span>
                <span>
                  Imported {importResult.count} {importResult.type}
                  {importResult.count !== 1 ? 's' : ''} successfully.
                </span>
              </div>
            )}

            {/* Error message */}
            {importError && (
              <div
                style={{
                  marginTop: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem 1rem',
                  borderRadius: 8,
                  background: 'rgba(224,82,82,0.08)',
                  border: '1px solid rgba(224,82,82,0.3)',
                  color: 'var(--color-danger)',
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.04em',
                }}
              >
                <span>✕</span>
                <span>{importError}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Bestiary ─────────────────────────────────────────────────────── */}
      <section className="animate-reveal-up delay-275" style={{ marginBottom: '2.5rem' }}>
        <SectionTitle icon="☠" title="Bestiary" count={bestiaryQuery.data?.total} />
        <div
          style={{
            background: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
            border: '1px solid var(--color-border)',
            borderRadius: 12,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(90deg, transparent, rgba(201,168,76,0.3), transparent)' }} />

          {/* Search + filters */}
          <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--color-border)', display: 'flex', flexWrap: 'wrap', gap: '0.625rem', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search monsters…"
              value={bestiarySearch}
              onChange={e => setBestiarySearch(e.target.value)}
              className="fantasy-input"
              style={{ flex: '1 1 160px', minWidth: 0, fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}
            />
            <select value={bestiaryCrFilter} onChange={e => setBestiaryCrFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}>
              <option value="">All CRs</option>
              {['0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30'].map(cr => (
                <option key={cr} value={cr}>CR {cr}</option>
              ))}
            </select>
            <select value={bestiaryTypeFilter} onChange={e => setBestiaryTypeFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}>
              <option value="">All Types</option>
              {['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead'].map(t => (
                <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
              ))}
            </select>
          </div>

          {/* Two-pane layout: list + detail */}
          <div style={{ display: 'flex', minHeight: 320, maxHeight: 480 }}>
            {/* Monster list */}
            <div style={{ width: 220, flexShrink: 0, borderRight: '1px solid var(--color-border)', overflowY: 'auto' }}>
              {bestiaryQuery.isLoading && <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Loading…</div>}
              {(bestiaryQuery.data?.monsters ?? []).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMonster(m)}
                  style={{
                    display: 'flex', flexDirection: 'column', width: '100%', textAlign: 'left',
                    padding: '0.5rem 0.75rem', gap: '0.1rem',
                    background: selectedMonster?.id === m.id ? 'rgba(124,92,191,0.15)' : 'transparent',
                    borderBottom: '1px solid rgba(30,40,64,0.4)',
                    cursor: 'pointer', border: 'none',
                    borderLeft: selectedMonster?.id === m.id ? '2px solid var(--color-primary)' : '2px solid transparent',
                    transition: 'background 0.15s',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text)', fontWeight: 500 }}>{m.name}</span>
                  <span style={{ fontSize: '0.66rem', color: 'var(--color-text-dim)' }}>CR {m.cr} · {m.type}</span>
                </button>
              ))}
              {!bestiaryQuery.isLoading && (bestiaryQuery.data?.monsters ?? []).length === 0 && (
                <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>No monsters found.</div>
              )}
            </div>

            {/* Monster detail */}
            <div style={{ flex: 1, overflowY: 'auto', padding: selectedMonster ? '1rem 1.25rem' : 0 }}>
              {selectedMonster ? (
                <div className="dm-bestiary-statblock">
                  <div className="dm-bestiary-statblock-header">
                    <div>
                      <h3 className="dm-bestiary-monster-name">{selectedMonster.name}</h3>
                      <p className="dm-bestiary-monster-meta">{selectedMonster.size} {selectedMonster.type}{selectedMonster.alignment ? `, ${selectedMonster.alignment}` : ''}</p>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: selectedMonster.cr >= '10' ? '#ef4444' : selectedMonster.cr >= '5' ? '#f97316' : selectedMonster.cr >= '3' ? '#fbbf24' : '#4ade80' }}>CR {selectedMonster.cr}</span>
                  </div>
                  <div className="dm-bestiary-divider" />
                  <div className="dm-bestiary-stats-row">
                    <div><strong>AC</strong> {selectedMonster.ac}{selectedMonster.acNotes ? ` (${selectedMonster.acNotes})` : ''}</div>
                    <div><strong>HP</strong> {selectedMonster.hpAverage}{selectedMonster.hpFormula ? ` (${selectedMonster.hpFormula})` : ''}</div>
                    <div><strong>Speed</strong> {Object.entries(selectedMonster.speed).map(([k,v]) => k === 'walk' ? `${v} ft.` : `${k} ${v} ft.`).join(', ')}</div>
                  </div>
                  <div className="dm-bestiary-divider" />
                  <div className="dm-bestiary-ability-row">
                    {(['str','dex','con','int','wis','cha'] as const).map(ab => {
                      const score = selectedMonster[ab];
                      const mod = Math.floor((score - 10) / 2);
                      return (
                        <div key={ab} className="dm-bestiary-ability-cell">
                          <span style={{ fontSize: '0.6rem', color: 'var(--color-text-dim)', textTransform: 'uppercase' }}>{ab}</span>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{score}</span>
                          <span style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>{mod >= 0 ? `+${mod}` : mod}</span>
                        </div>
                      );
                    })}
                  </div>
                  {selectedMonster.traits.length > 0 && <>
                    <div className="dm-bestiary-divider" />
                    <div style={{ fontSize: '0.7rem' }}><strong style={{ color: 'var(--color-gold)', display: 'block', marginBottom: '0.25rem' }}>Traits</strong>
                      {selectedMonster.traits.map((t, i) => <div key={i} style={{ marginBottom: '0.2rem' }}><strong>{t.name}.</strong> {t.desc}</div>)}
                    </div>
                  </>}
                  {selectedMonster.actions.length > 0 && <>
                    <div className="dm-bestiary-divider" />
                    <div style={{ fontSize: '0.7rem' }}><strong style={{ color: 'var(--color-gold)', display: 'block', marginBottom: '0.25rem' }}>Actions</strong>
                      {selectedMonster.actions.map((a, i) => <div key={i} style={{ marginBottom: '0.2rem' }}><strong>{a.name}.</strong> {a.desc}</div>)}
                    </div>
                  </>}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--color-text-dim)', fontSize: '0.8rem', fontFamily: 'var(--font-display)', letterSpacing: '0.06em' }}>
                  Select a monster to view its stat block
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Items Browser ─────────────────────────────────────────────────── */}
      <section className="animate-reveal-up delay-280" style={{ marginBottom: '2.5rem' }}>
        <SectionTitle icon="⬡" title="Items" count={itemsQuery.data?.total} />
        <div
          style={{
            background: 'linear-gradient(135deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
            border: '1px solid var(--color-border)',
            borderRadius: 12,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 1, background: 'linear-gradient(90deg, transparent, rgba(124,92,191,0.3), transparent)' }} />

          {/* Search + filters */}
          <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--color-border)', display: 'flex', flexWrap: 'wrap', gap: '0.625rem', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search items…"
              value={itemSearch}
              onChange={e => setItemSearch(e.target.value)}
              className="fantasy-input"
              style={{ flex: '1 1 160px', minWidth: 0, fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}
            />
            <select value={itemTypeFilter} onChange={e => setItemTypeFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}>
              <option value="">All Types</option>
              {['weapon','armor','potion','scroll','wondrous','adventuring_gear','tool','ring','rod','staff','wand'].map(t => (
                <option key={t} value={t}>{t.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}</option>
              ))}
            </select>
            <select value={itemRarityFilter} onChange={e => setItemRarityFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.83rem', padding: '0.4rem 0.625rem' }}>
              <option value="">All Rarities</option>
              {['common','uncommon','rare','very rare','legendary','artifact'].map(r => (
                <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
              ))}
            </select>
          </div>

          {/* Two-pane layout */}
          <div style={{ display: 'flex', minHeight: 280, maxHeight: 400 }}>
            {/* Item list */}
            <div style={{ width: 240, flexShrink: 0, borderRight: '1px solid var(--color-border)', overflowY: 'auto' }}>
              {itemsQuery.isLoading && <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Loading…</div>}
              {(itemsQuery.data?.items ?? []).map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  style={{
                    display: 'flex', flexDirection: 'column', width: '100%', textAlign: 'left',
                    padding: '0.5rem 0.75rem', gap: '0.1rem',
                    background: selectedItem?.id === item.id ? 'rgba(124,92,191,0.15)' : 'transparent',
                    borderBottom: '1px solid rgba(30,40,64,0.4)',
                    cursor: 'pointer', border: 'none',
                    borderLeft: selectedItem?.id === item.id ? '2px solid var(--color-primary)' : '2px solid transparent',
                    transition: 'background 0.15s',
                  }}
                >
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text)', fontWeight: 500 }}>{item.name}</span>
                  <span style={{ fontSize: '0.66rem', color: 'var(--color-text-dim)' }}>{item.type.replace(/_/g,' ')} · {item.rarity}</span>
                </button>
              ))}
              {!itemsQuery.isLoading && (itemsQuery.data?.items ?? []).length === 0 && (
                <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>No items found.</div>
              )}
            </div>

            {/* Item detail */}
            <div style={{ flex: 1, overflowY: 'auto', padding: selectedItem ? '1rem 1.25rem' : 0 }}>
              {selectedItem ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--color-text)', marginBottom: '0.15rem' }}>{selectedItem.name}</h3>
                      <p style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
                        {selectedItem.type.replace(/_/g,' ')}{selectedItem.requiresAttunement ? ' (requires attunement)' : ''}
                      </p>
                    </div>
                    <span style={{
                      fontSize: '0.65rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: 4,
                      background: selectedItem.rarity === 'legendary' ? 'rgba(251,146,60,0.15)' : selectedItem.rarity === 'rare' ? 'rgba(124,92,191,0.15)' : selectedItem.rarity === 'uncommon' ? 'rgba(74,222,128,0.12)' : 'rgba(148,163,184,0.12)',
                      color: selectedItem.rarity === 'legendary' ? '#fb923c' : selectedItem.rarity === 'rare' ? '#a78bfa' : selectedItem.rarity === 'uncommon' ? '#4ade80' : '#94a3b8',
                      border: '1px solid currentColor', textTransform: 'capitalize',
                    }}>{selectedItem.rarity}</span>
                  </div>
                  <div style={{ height: 1, background: 'var(--color-border)' }} />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.72rem' }}>
                    {selectedItem.damage && <span><strong style={{ color: 'var(--color-gold)' }}>Damage:</strong> {selectedItem.damage} {selectedItem.damageType}</span>}
                    {selectedItem.cost && <span><strong style={{ color: 'var(--color-gold)' }}>Cost:</strong> {selectedItem.cost}</span>}
                    {selectedItem.weight != null && <span><strong style={{ color: 'var(--color-gold)' }}>Weight:</strong> {selectedItem.weight} lb.</span>}
                  </div>
                  {selectedItem.description && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{selectedItem.description}</p>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--color-text-dim)', fontSize: '0.8rem', fontFamily: 'var(--font-display)', letterSpacing: '0.06em' }}>
                  Select an item to view details
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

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
