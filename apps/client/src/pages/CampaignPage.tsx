// ---------------------------------------------------------------------------
// CampaignPage — Redesigned Campaign Lobby with 3D Player Wheel
// Features:
//   - Immersive 3D rotating carousel of players at the top
//   - Clean, organized panels for all lobby features
//   - DM-only bestiary and items sections (hidden from players)
//   - Beautiful fantasy styling with smooth animations
// ---------------------------------------------------------------------------

import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { CampaignDetailResponse, CampaignPlayer } from '../types';
import {
  useCampaign,
  useDeleteCampaign,
  useTransferDm,
  useSetActiveMap,
  useAssignCharacter,
} from '../hooks/useCampaigns';
import { useMaps, useCreateMap, useDeleteMap, useUploadMapImage } from '../hooks/useMaps';
import { useCharacters } from '../hooks/useCharacters';
import { CharacterSelectCard } from '../components/character/CharacterSelectCard';
import { useAuthStore } from '../stores/authStore';
import { useCampaignLobby } from '../hooks/useCampaignLobby';
import { useSessionStore } from '../stores/sessionStore';
import { capitalize } from '../utils/format';
import { importCustomContent } from '../services/custom-content.service';
import { useContentBrowse, useImportedSources } from '../hooks/useContentLibrary';
import { StatBlockClassic } from '../components/content/StatBlockClassic';
import { ItemStatBlock } from '../components/content/ItemStatBlock';

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENTS
// ══════════════════════════════════════════════════════════════════════════════

// ── Rune Loader ───────────────────────────────────────────────────────────────
function RuneLoader({ label }: { label: string }) {
  return (
    <div className="animate-fade-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '4rem' }}>
      <div style={{ position: 'relative', width: 32, height: 32 }}>
        <div style={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          border: '2px solid var(--color-primary)',
          borderTopColor: 'transparent',
          animation: 'rune-spin 1s linear infinite',
        }} />
      </div>
      <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem', letterSpacing: '0.1em', color: 'var(--color-text-dim)' }}>
        {label}
      </span>
    </div>
  );
}

// ── 3D Player Wheel ───────────────────────────────────────────────────────────
interface PlayerWheelProps {
  players: CampaignPlayer[];
  presence: { userId: string }[];
  currentUserId?: string;
  dmUserId?: string;
}

function PlayerWheel({ players, presence, currentUserId, dmUserId }: PlayerWheelProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const onlineUserIds = useMemo(() => new Set(presence.map(p => p.userId)), [presence]);
  
  // Auto-rotate every 5 seconds if more than 1 player
  useEffect(() => {
    if (players.length <= 1) return;
    const interval = setInterval(() => {
      setActiveIndex(prev => (prev + 1) % players.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [players.length]);

  const handlePrev = () => {
    setActiveIndex(prev => (prev - 1 + players.length) % players.length);
  };

  const handleNext = () => {
    setActiveIndex(prev => (prev + 1) % players.length);
  };

  if (players.length === 0) {
    return (
      <div className="player-wheel-empty animate-fade-in">
        <div className="player-wheel-empty-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
          </svg>
        </div>
        <p className="player-wheel-empty-text">No adventurers have joined yet</p>
        <p style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)' }}>Share the invite code to gather your party</p>
      </div>
    );
  }

  // Calculate card positions in a circular arrangement
  const radius = 220; // Distance from center
  const angleStep = (2 * Math.PI) / Math.max(players.length, 3);

  return (
    <div className="player-wheel-scene">
      {/* Navigation arrows */}
      {players.length > 1 && (
        <>
          <button className="player-wheel-nav player-wheel-nav--prev" onClick={handlePrev} aria-label="Previous player">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button className="player-wheel-nav player-wheel-nav--next" onClick={handleNext} aria-label="Next player">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <polyline points="9 6 15 12 9 18" />
            </svg>
          </button>
        </>
      )}

      {/* 3D Wheel */}
      <div className="player-wheel" style={{ transform: `rotateY(${-activeIndex * (360 / Math.max(players.length, 3))}deg)` }}>
        {players.map((player, index) => {
          const angle = index * angleStep;
          const x = Math.sin(angle) * radius;
          const z = Math.cos(angle) * radius;
          const rotateY = (index * 360) / Math.max(players.length, 3);
          const isActive = index === activeIndex;
          const isOnline = onlineUserIds.has(player.userId);
          const isDm = player.userId === dmUserId;
          const isYou = player.userId === currentUserId;
          const displayName = player.username ?? player.userId.slice(0, 8);

          return (
            <div
              key={`${player.campaignId}-${player.userId}`}
              className={`player-wheel-card ${isActive ? 'player-wheel-card--active' : ''}`}
              onClick={() => setActiveIndex(index)}
              style={{
                transform: `translateX(-50%) translateZ(${z}px) translateX(${x}px) rotateY(${rotateY}deg)`,
                left: '50%',
                opacity: isActive ? 1 : 0.4,
                filter: isActive ? 'none' : 'blur(1px) brightness(0.7)',
                zIndex: isActive ? 10 : 1,
              }}
            >
              <div className="player-wheel-card-inner">
                {/* Online indicator */}
                {isOnline && <div className="player-wheel-card-online" title="Online" />}
                
                {/* Background - portrait or placeholder */}
                <div className="player-wheel-card-bg">
                  {player.portraitUrl ? (
                    <img src={player.portraitUrl} alt="" />
                  ) : (
                    <div className="player-wheel-card-bg-placeholder">
                      <span>{displayName.charAt(0).toUpperCase()}</span>
                    </div>
                  )}
                </div>

                {/* Gradient overlay */}
                <div className="player-wheel-card-gradient" />

                {/* Content */}
                <div className="player-wheel-card-content">
                  <span className={`player-wheel-card-role ${isDm ? 'player-wheel-card-role--dm' : 'player-wheel-card-role--player'}`}>
                    {isDm ? '◈ Dungeon Master' : '⟡ Player'}
                    {isYou && <span style={{ marginLeft: '0.3rem', opacity: 0.7 }}>• you</span>}
                  </span>
                  <h4 className="player-wheel-card-name">{displayName}</h4>
                  <p className="player-wheel-card-character">
                    {player.characterName ? `Playing ${player.characterName}` : 'No character assigned'}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Indicator dots */}
      {players.length > 1 && (
        <div style={{
          position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)',
          display: 'flex', gap: '0.5rem', zIndex: 20,
        }}>
          {players.map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveIndex(i)}
              style={{
                width: i === activeIndex ? 24 : 8,
                height: 8,
                borderRadius: 999,
                background: i === activeIndex ? 'var(--color-primary)' : 'var(--color-border-glow)',
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
              }}
              aria-label={`Go to player ${i + 1}`}
            />
          ))}
        </div>
      )}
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
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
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
          <button type="button" onClick={onCancel} disabled={isPending} className="create-map-modal__close" aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="create-map-modal__divider" />
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSubmit(name.trim()); }} className="create-map-modal__body">
          <label className="create-map-modal__label" htmlFor="map-name-input">Map Name</label>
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
          <div className="create-map-modal__footer">
            <button type="button" onClick={onCancel} disabled={isPending} className="btn-fantasy-ghost create-map-modal__btn-cancel">Cancel</button>
            <button type="submit" disabled={isPending || !name.trim()} className="btn-fantasy create-map-modal__btn-submit">
              {isPending ? <span className="create-map-modal__spinner-wrap"><span className="create-map-modal__spinner" />Creating…</span> : 'Create Map'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN CAMPAIGN PAGE
// ══════════════════════════════════════════════════════════════════════════════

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
  const [gridNotice, setGridNotice] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  // DM Tools Tab state
  const [dmTab, setDmTab] = useState<'bestiary' | 'items' | 'import'>('bestiary');

  // Bestiary browser state
  const [bestiarySearch, setBestiarySearch] = useState('');
  const [bestiaryCrFilter, setBestiaryCrFilter] = useState('');
  const [bestiaryTypeFilter, setBestiaryTypeFilter] = useState('');
  const [bestiarySourceFilter, setBestiarySourceFilter] = useState('');
  const [selectedMonsterId, setSelectedMonsterId] = useState<string | null>(null);
  const importedSourcesQuery = useImportedSources(id!);
  const importedSources = importedSourcesQuery.data?.sources ?? [];
  const bestiaryQuery = useContentBrowse(id!, 'monster', {
    search: bestiarySearch || undefined,
    source: bestiarySourceFilter || undefined,
    crMin: bestiaryCrFilter || undefined,
    monsterType: bestiaryTypeFilter || undefined,
    limit: 100,
  });
  const monsters = bestiaryQuery.data?.items ?? [];
  const selectedMonster = monsters.find(m => m.id === selectedMonsterId) ?? null;

  // Items browser state
  const [itemSearch, setItemSearch] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState('');
  const [itemRarityFilter, setItemRarityFilter] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [itemSourceFilter, setItemSourceFilter] = useState('');
  const itemsQuery = useContentBrowse(id!, 'item', {
    search: itemSearch || undefined,
    source: itemSourceFilter || undefined,
    itemType: itemTypeFilter || undefined,
    rarity: itemRarityFilter || undefined,
    limit: 100,
  });
  const items = itemsQuery.data?.items ?? [];
  const selectedItem = items.find(i => i.id === selectedItemId) ?? null;

  // Import content state
  const [importType, setImportType] = useState<'monster' | 'item'>('monster');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ type: string; count: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Invite code copy state
  const [inviteCopied, setInviteCopied] = useState(false);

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
  }, [storePlayers, queryClient, id]);

  // ── Loading / Error states ─────────────────────────────────────────────────
  if (campaignQuery.isLoading) return <RuneLoader label="Summoning campaign…" />;
  if (campaignQuery.error || !campaignQuery.data) {
    return (
      <div style={{ padding: '4rem', textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', marginBottom: '1rem', opacity: 0.2 }}>⚠</div>
        <p style={{ color: 'var(--color-danger)', fontFamily: 'var(--font-display)', fontSize: '1rem', marginBottom: '1.5rem' }}>
          Failed to load campaign
        </p>
        <Link to="/" className="btn-fantasy-ghost" style={{ textDecoration: 'none' }}>← Return to Hall</Link>
      </div>
    );
  }

  // ── Derived state ──────────────────────────────────────────────────────────
  const { campaign, players } = campaignQuery.data;
  const isDM = campaign.dmUserId === currentUserId;
  const maps = mapsQuery.data ?? [];
  const sessionUrl = `/campaigns/${campaign.id}/session`;
  const activeMapId = storeActiveMapId ?? campaign.activeMapId;
  const myPlayer = players.find((p) => p.userId === currentUserId);
  const onlineCount = presence.length;

  const statusColors = { active: 'var(--color-success)', paused: 'var(--color-warning)', ended: 'var(--color-text-dim)' } as const;
  const statusColor = statusColors[campaign.status as keyof typeof statusColors] ?? statusColors.ended;

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this campaign? This cannot be undone.')) return;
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
              message: gd.source === 'filename' ? `Grid read from filename: ${dims}.` : gd.source === 'detection' ? `Grid auto-detected: ${dims}.` : `No grid lines detected — set to ${dims}.`,
              type: gd.source !== 'fallback' ? 'success' : 'info',
            });
          } else {
            setGridNotice({ message: 'Grid not determined — open Grid Settings to align manually.', type: 'info' });
          }
          setTimeout(() => setGridNotice(null), 8000);
        },
        onSettled: () => setUploadingMapId(null),
      },
    );
  };

  const handleTransferDm = (newDmUserId: string, newDmUsername: string) => {
    if (!confirm(`Transfer DM role to ${newDmUsername}? You will become a player.`)) return;
    transferDmMutation.mutate(newDmUserId, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: ['campaigns', campaign.id] }),
    });
  };

  const handleCharacterSelect = (characterId: string) => {
    assignCharacterMutation.mutate({ characterId: characterId || null });
  };

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(campaign.inviteCode).then(() => {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2000);
    });
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const text = await importFile.text();
      const data = JSON.parse(text);
      const result = await importCustomContent({ type: importType, campaignId: campaign.id, data });
      setImportResult(result);
      setImportFile(null);
      // Refresh queries
      if (importType === 'monster') queryClient.invalidateQueries({ queryKey: ['content-browse', id!, 'monster'] });
      else queryClient.invalidateQueries({ queryKey: ['content-browse', id!, 'item'] });
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════════════════

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 1rem' }}>
      {/* ═══════════════════════════════════════════════════════════════════════
          CAMPAIGN HEADER
          ═══════════════════════════════════════════════════════════════════════ */}
      <header className="animate-reveal-up" style={{ marginBottom: '1rem', paddingTop: '0.5rem' }}>
        <Link to="/" style={{
          display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
          textDecoration: 'none', fontFamily: 'var(--font-display)',
          fontSize: '0.72rem', letterSpacing: '0.1em', color: 'var(--color-text-dim)',
          marginBottom: '1rem', transition: 'color 0.2s',
        }} className="back-link">
          ← The Adventurer's Hall
        </Link>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1.5rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{
                display: 'flex', alignItems: 'center', gap: '0.35rem',
                fontSize: '0.68rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em',
                color: statusColor, animation: campaign.status === 'active' ? 'twinkle 2s ease-in-out infinite' : 'none',
              }}>
                {campaign.status === 'active' ? '◉' : campaign.status === 'paused' ? '◎' : '○'} {capitalize(campaign.status)}
              </span>
              {isDM && (
                <span style={{
                  padding: '0.15rem 0.55rem', borderRadius: 999,
                  fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em',
                  background: 'rgba(124,92,191,0.15)', color: 'var(--color-primary-hover)',
                  border: '1px solid rgba(124,92,191,0.3)',
                }}>◈ Dungeon Master</span>
              )}
              {onlineCount > 0 && (
                <span style={{
                  display: 'flex', alignItems: 'center', gap: '0.35rem',
                  fontSize: '0.68rem', fontFamily: 'var(--font-display)', letterSpacing: '0.08em',
                  color: 'var(--color-success)',
                }}>
                  <span style={{
                    width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)',
                    boxShadow: '0 0 6px var(--color-success)', display: 'inline-block',
                  }} />
                  {onlineCount} online
                </span>
              )}
            </div>
            <h1 className="text-shimmer-gold" style={{
              fontFamily: 'var(--font-display)', fontSize: 'clamp(1.4rem, 3.5vw, 2rem)',
              fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.35rem',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {campaign.name}
            </h1>
            {campaign.description && (
              <p style={{
                fontFamily: 'var(--font-body)', fontSize: '0.92rem', color: 'var(--color-text-muted)',
                fontStyle: 'italic', maxWidth: '55ch', lineHeight: 1.5,
              }}>{campaign.description}</p>
            )}
          </div>

          {/* Header actions */}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', flexShrink: 0 }}>
            {isDM && (
              <button
                onClick={handleDelete}
                disabled={deleteMutation.isPending}
                className="btn-fantasy-ghost"
                style={{ fontSize: '0.75rem', padding: '0.5rem 1rem', borderColor: 'rgba(224,82,82,0.35)', color: 'var(--color-danger)' }}
              >
                {deleteMutation.isPending ? 'Deleting…' : '✕ Delete'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════════════════════════
          PLAYER WHEEL HERO SECTION
          ═══════════════════════════════════════════════════════════════════════ */}
      <section className="lobby-hero animate-reveal-up delay-100">
        <div className="lobby-hero-title">
          <h2>The Party</h2>
          <p className="player-count">{players.length} adventurer{players.length !== 1 ? 's' : ''}</p>
        </div>
        <PlayerWheel
          players={players}
          presence={presence}
          currentUserId={currentUserId}
          dmUserId={campaign.dmUserId}
        />
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          MAIN CONTENT GRID
          ═══════════════════════════════════════════════════════════════════════ */}
      <div className="lobby-grid">
        {/* ─── LEFT COLUMN ─────────────────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* ── Session Card ───────────────────────────────────────────────────── */}
          <section className="lobby-session-card animate-reveal-up delay-150">
            <span className="lobby-session-card-bg">⚔</span>
            <div className="lobby-session-info">
              <p className="lobby-session-label">{isDM ? 'Session Control' : 'Campaign Session'}</p>
              <p className="lobby-session-map-name">
                {activeMapId
                  ? `Active: ${maps.find(m => m.id === activeMapId)?.name ?? 'Map'}`
                  : isDM
                    ? 'No active map selected'
                    : 'Awaiting Dungeon Master…'}
              </p>
              <p className="lobby-session-status">
                {isDM
                  ? 'Select a map below then launch the virtual tabletop.'
                  : sessionActive
                    ? 'The session is live — join the adventure!'
                    : activeMapId
                      ? 'Waiting for the DM to start the session…'
                      : 'The DM has not yet set an active map.'}
              </p>
              {!isDM && (
                <div className={`lobby-session-indicator ${sessionActive ? 'lobby-session-indicator--active' : 'lobby-session-indicator--inactive'}`}>
                  <span className="lobby-session-indicator-dot" />
                  {sessionActive ? 'Session Active' : 'Session Not Started'}
                </div>
              )}
              <Link
                to={sessionUrl}
                className={isDM || sessionActive ? 'btn-fantasy-lg' : 'btn-fantasy-ghost-lg'}
                style={{
                  textDecoration: 'none',
                  opacity: isDM || sessionActive ? 1 : 0.5,
                  pointerEvents: isDM || sessionActive ? 'auto' : 'none',
                  marginTop: '0.5rem',
                }}
                onClick={!isDM && !sessionActive ? (e) => e.preventDefault() : undefined}
                aria-disabled={!isDM && !sessionActive}
              >
                <span>{isDM ? '▶' : '⟡'}</span>
                {isDM ? 'Start Session' : 'Join Session'}
              </Link>
            </div>
          </section>

          {/* ── Character Selector (Players only) ──────────────────────────────── */}
          {!isDM && (
            <section className="lobby-panel animate-reveal-up delay-200">
              <div className="lobby-panel-header">
                <div className="lobby-panel-title">
                  <div className="lobby-panel-title-icon">✦</div>
                  <h3>Your Champion</h3>
                </div>
                {assignCharacterMutation.isPending && (
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', border: '1.5px solid var(--color-primary)', borderTopColor: 'transparent', animation: 'rune-spin 0.8s linear infinite' }} />
                    Saving…
                  </span>
                )}
                {myPlayer?.characterId && !assignCharacterMutation.isPending && (
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-success)' }}>✓ Champion set</span>
                )}
              </div>
              <div className="lobby-panel-body">
                {charactersQuery.isLoading ? (
                  <RuneLoader label="Loading characters…" />
                ) : (charactersQuery.data?.characters?.length ?? 0) === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <div style={{ fontSize: '2rem', marginBottom: '0.75rem', opacity: 0.2 }}>⚔</div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '1rem' }}>No characters found. Forge your hero first.</p>
                    <Link to={`/characters/new?campaignId=${campaign.id}`} className="btn-fantasy" style={{ textDecoration: 'none' }}>Create Character</Link>
                  </div>
                ) : (
                  <>
                    <p style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)', marginBottom: '1rem' }}>
                      Select the hero you will bring into this campaign. Click a card to choose — click again to deselect.
                    </p>
                    <div className="lobby-character-grid">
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
                    <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                      <Link to={`/characters/new?campaignId=${campaign.id}`} className="btn-fantasy" style={{ textDecoration: 'none', fontSize: '0.75rem', padding: '0.4rem 1rem' }}>+ Create Character</Link>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {/* ── Maps Section (DM only) ─────────────────────────────────────────── */}
          {isDM && (
            <section className="lobby-panel animate-reveal-up delay-200">
              <div className="lobby-panel-header">
                <div className="lobby-panel-title">
                  <div className="lobby-panel-title-icon">⬡</div>
                  <h3>Maps <span className="count">({maps.length})</span></h3>
                </div>
                <button onClick={() => setShowCreateMap(true)} className="btn-fantasy" style={{ fontSize: '0.75rem', padding: '0.4rem 1rem' }}>
                  + New Map
                </button>
              </div>
              <div className="lobby-panel-body">
                {/* Grid notice */}
                {gridNotice && (
                  <div style={{
                    display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                    borderRadius: 8, padding: '0.75rem 1rem', marginBottom: '1rem',
                    background: gridNotice.type === 'success' ? 'rgba(61,184,122,0.08)' : 'rgba(224,160,48,0.08)',
                    border: `1px solid ${gridNotice.type === 'success' ? 'rgba(61,184,122,0.3)' : 'rgba(224,160,48,0.3)'}`,
                    color: gridNotice.type === 'success' ? 'var(--color-success)' : 'var(--color-warning)',
                    fontSize: '0.82rem',
                  }}>
                    <span style={{ flexShrink: 0 }}>{gridNotice.type === 'success' ? '✓' : 'ℹ'}</span>
                    <span style={{ flex: 1 }}>{gridNotice.message}</span>
                    <button onClick={() => setGridNotice(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.6, color: 'inherit', fontSize: '0.85rem' }}>✕</button>
                  </div>
                )}

                {mapsQuery.isLoading ? (
                  <RuneLoader label="Loading maps…" />
                ) : maps.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem' }}>
                    <div style={{ fontSize: '2rem', marginBottom: '0.75rem', opacity: 0.2 }}>🗺</div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '1rem' }}>No maps yet. Create your first realm.</p>
                    <button onClick={() => setShowCreateMap(true)} className="btn-fantasy">Create Map</button>
                  </div>
                ) : (
                  <div className="lobby-maps-grid">
                    {maps.map((map) => {
                      const isActive = activeMapId === map.id;
                      return (
                        <div key={map.id} className={`map-card map-card--v2${isActive ? ' map-card--active' : ''}`}>
                          {isActive && (
                            <div className="map-card__active-badge"><span className="map-card__active-dot" />Active</div>
                          )}
                          <div className="map-card__thumb">
                            {map.imageUrl ? (
                              <img src={map.imageUrl} alt={map.name} className="map-card__thumb-img" />
                            ) : (
                              <div className="map-card__thumb-placeholder">
                                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity="0.25">
                                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                                  <line x1="9" y1="3" x2="9" y2="18" />
                                  <line x1="15" y1="6" x2="15" y2="21" />
                                </svg>
                              </div>
                            )}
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
                          <div className="map-card__body">
                            <div className="map-card__name-row">
                              <div className="map-card__name-col">
                                <p className="map-card__name">{map.name}</p>
                                <p className="map-card__meta">
                                  {map.gridWidth}×{map.gridHeight}<span className="map-card__meta-dot">·</span>{map.gridType}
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
                                disabled={setActiveMapMutation.isPending}
                                className="btn-fantasy-ghost map-card__set-active-btn"
                              >
                                {setActiveMapMutation.isPending ? 'Setting…' : 'Set as Active'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ── DM Tools (Bestiary, Items, Import) — DM ONLY ─────────────────────── */}
          {isDM && (
            <section className="lobby-panel animate-reveal-up delay-250">
              {/* Tabs */}
              <div className="dm-tools-tabs">
                <button
                  className={`dm-tools-tab ${dmTab === 'bestiary' ? 'dm-tools-tab--active' : ''}`}
                  onClick={() => setDmTab('bestiary')}
                >
                  <span>☠</span>
                  Bestiary
                  <span className="dm-tools-tab-count">{bestiaryQuery.data?.total ?? 0}</span>
                </button>
                <button
                  className={`dm-tools-tab ${dmTab === 'items' ? 'dm-tools-tab--active' : ''}`}
                  onClick={() => setDmTab('items')}
                >
                  <span>⬡</span>
                  Items
                  <span className="dm-tools-tab-count">{itemsQuery.data?.total ?? 0}</span>
                </button>
                <button
                  className={`dm-tools-tab ${dmTab === 'import' ? 'dm-tools-tab--active' : ''}`}
                  onClick={() => setDmTab('import')}
                >
                  <span>↑</span>
                  Import
                </button>
              </div>

              {/* Tab content */}
              {dmTab === 'bestiary' && (
                <div className="lobby-content-browser">
                  <div className="lobby-content-list">
                    <div className="lobby-content-search">
                      <input
                        type="search"
                        placeholder="Search monsters…"
                        value={bestiarySearch}
                        onChange={e => { setBestiarySearch(e.target.value); setSelectedMonsterId(null); }}
                        className="fantasy-input"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                      <select value={bestiaryTypeFilter} onChange={e => setBestiaryTypeFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}>
                        <option value="">Type</option>
                        {['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead'].map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <select value={bestiaryCrFilter} onChange={e => setBestiaryCrFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem', width: '4rem' }}>
                        <option value="">CR</option>
                        {['0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30'].map(cr => <option key={cr} value={cr}>{cr}</option>)}
                      </select>
                      {(() => {
                        const monsterSources = importedSources.filter(s => (s.contentCounts as Record<string, number> | null)?.monster);
                        return monsterSources.length > 1 ? (
                          <select value={bestiarySourceFilter} onChange={e => setBestiarySourceFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}>
                            <option value="">All Books</option>
                            {monsterSources.map(s => <option key={s.source} value={s.source}>{s.sourceName}</option>)}
                          </select>
                        ) : null;
                      })()}
                    </div>
                    <div className="lobby-content-items">
                      {bestiaryQuery.isLoading && <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Loading…</div>}
                      {monsters.map(m => (
                        <button
                          key={m.id}
                          className={`lobby-content-item ${selectedMonsterId === m.id ? 'lobby-content-item--selected' : ''}`}
                          onClick={() => setSelectedMonsterId(m.id)}
                        >
                          {/* Token thumbnail — fallback letter always visible, image overlays */}
                          <span style={{
                            width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: 'rgba(146, 38, 16, 0.1)', border: '1.5px solid rgba(146, 38, 16, 0.25)',
                            fontSize: '0.65rem', color: '#922610', fontFamily: 'var(--font-display)', fontWeight: 700,
                            position: 'relative', overflow: 'hidden',
                          }}>
                            {m.name.charAt(0)}
                            {m.resolvedData.tokenUrl ? (
                              <img
                                src={String(m.resolvedData.tokenUrl)}
                                alt=""
                                loading="lazy"
                                style={{
                                  position: 'absolute', inset: 0,
                                  width: '100%', height: '100%', borderRadius: '50%',
                                  objectFit: 'cover',
                                }}
                                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                              />
                            ) : null}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p className="lobby-content-item-name">{m.name}</p>
                            <p className="lobby-content-item-meta">{String(m.resolvedData.type ?? '')} · CR {String(m.resolvedData.cr ?? '—')}</p>
                          </div>
                        </button>
                      ))}
                      {!bestiaryQuery.isLoading && monsters.length === 0 && (
                        <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-text-dim)', fontSize: '0.8rem' }}>
                          {bestiarySearch || bestiaryCrFilter || bestiaryTypeFilter || bestiarySourceFilter ? 'No matching monsters.' : 'No monsters imported. Use Import tab.'}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className={`lobby-content-detail${selectedMonster ? '' : ' lobby-content-detail--empty'}`} style={{ background: selectedMonster ? '#fdf1dc' : 'transparent' }}>
                    {selectedMonster ? (
                      <div style={{ width: '100%' }}>
                        {/* Fluff image — 5etools style: cropped from top if too tall */}
                        {selectedMonster.resolvedData.fluffImageUrl ? (
                          <div style={{
                            width: '100%',
                            maxHeight: 280,
                            overflow: 'hidden',
                            position: 'relative',
                            borderBottom: '3px solid #e69a28',
                          }}>
                            <img
                              src={String(selectedMonster.resolvedData.fluffImageUrl)}
                              alt={selectedMonster.name}
                              loading="lazy"
                              style={{
                                width: '100%',
                                display: 'block',
                                objectFit: 'cover',
                                objectPosition: 'top center',
                                minHeight: 180,
                                maxHeight: 280,
                              }}
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                            />
                            {selectedMonster.resolvedData.fluffImageCredit ? (
                              <span style={{
                                position: 'absolute',
                                bottom: 4,
                                right: 8,
                                fontSize: '0.58rem',
                                fontStyle: 'italic',
                                color: 'rgba(88, 23, 13, 0.6)',
                                background: 'rgba(253, 241, 220, 0.85)',
                                padding: '0.1rem 0.4rem',
                                borderRadius: 3,
                              }}>
                                Art: {String(selectedMonster.resolvedData.fluffImageCredit)}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                        <StatBlockClassic key={selectedMonster.id} data={selectedMonster.resolvedData} name={selectedMonster.name} />
                      </div>
                    ) : (
                      <p className="lobby-content-detail-empty">Select a creature to view its stat block</p>
                    )}
                  </div>
                </div>
              )}

              {dmTab === 'items' && (
                <div className="lobby-content-browser">
                  <div className="lobby-content-list">
                    <div className="lobby-content-search">
                      <input
                        type="text"
                        placeholder="Search items…"
                        value={itemSearch}
                        onChange={e => setItemSearch(e.target.value)}
                        className="fantasy-input"
                        style={{ flex: 1, fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                      <select value={itemTypeFilter} onChange={e => setItemTypeFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}>
                        <option value="">Type</option>
                        {['weapon','armor','potion','scroll','wondrous','adventuring_gear','tool','ring','rod','staff','wand'].map(t => <option key={t} value={t}>{t.replace(/_/g,' ')}</option>)}
                      </select>
                      <select value={itemRarityFilter} onChange={e => setItemRarityFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}>
                        <option value="">Rarity</option>
                        {['common','uncommon','rare','very rare','legendary','artifact'].map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                      {(() => {
                        const itemSources = importedSources.filter(s => (s.contentCounts as Record<string, number> | null)?.item || (s.contentCounts as Record<string, number> | null)?.base_item);
                        return itemSources.length > 1 ? (
                          <select value={itemSourceFilter} onChange={e => setItemSourceFilter(e.target.value)} className="fantasy-input" style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}>
                            <option value="">All Books</option>
                            {itemSources.map(s => <option key={s.source} value={s.source}>{s.sourceName}</option>)}
                          </select>
                        ) : null;
                      })()}
                    </div>
                    <div className="lobby-content-items">
                      {itemsQuery.isLoading && <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Loading…</div>}
                      {items.map(item => {
                        const rarity = String(item.resolvedData.rarity ?? 'none').toLowerCase();
                        const rc = rarity === 'legendary' ? '#ff8c00' : rarity === 'very rare' ? '#9810c0' : rarity === 'rare' ? '#4040ee' : rarity === 'uncommon' ? '#1a8b2e' : rarity === 'artifact' ? '#be8972' : '#808080';
                        const typeAbbr = String(item.resolvedData.type ?? 'G');
                        const typeIcon = typeAbbr === 'M' || typeAbbr === 'R' ? '⚔' : typeAbbr === 'HA' || typeAbbr === 'MA' || typeAbbr === 'LA' || typeAbbr === 'S' ? '🛡' : typeAbbr === 'P' ? '🧪' : typeAbbr === 'SC' ? '📜' : typeAbbr === 'RG' ? '💍' : typeAbbr === 'WD' ? '✨' : typeAbbr === 'RD' ? '🔮' : '◆';
                        return (
                          <button
                            key={item.id}
                            className={`lobby-content-item ${selectedItemId === item.id ? 'lobby-content-item--selected' : ''}`}
                            onClick={() => setSelectedItemId(item.id)}
                          >
                            <span style={{
                              width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              background: `${rc}18`, border: `1.5px solid ${rc}50`,
                              fontSize: '0.72rem',
                            }}>
                              {typeIcon}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p className="lobby-content-item-name">{item.name}</p>
                              <p className="lobby-content-item-meta">{String(item.resolvedData.type ?? '').replace(/_/g,' ')} · <span style={{ color: rc }}>{rarity}</span></p>
                            </div>
                          </button>
                        );
                      })}
                      {!itemsQuery.isLoading && items.length === 0 && (
                        <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-text-dim)', fontSize: '0.8rem' }}>
                          {itemSearch || itemTypeFilter || itemRarityFilter || itemSourceFilter ? 'No matching items.' : 'No items imported. Use Import tab.'}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className={`lobby-content-detail${selectedItem ? '' : ' lobby-content-detail--empty'}`} style={{ background: selectedItem ? '#fdf1dc' : 'transparent' }}>
                    {selectedItem ? (
                      <div style={{ width: '100%' }}>
                        <ItemStatBlock key={selectedItem.id} data={selectedItem.resolvedData} name={selectedItem.name} />
                      </div>
                    ) : (
                      <p className="lobby-content-detail-empty">Select an item to view its details</p>
                    )}
                  </div>
                </div>
              )}

              {dmTab === 'import' && (
                <div className="lobby-panel-body">
                  <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '1.25rem' }}>
                    Import monsters and items from 5etools JSON files. Select the content type, upload a file, and click Import.
                  </p>
                  
                  <div style={{ marginBottom: '1.25rem' }}>
                    <label style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: '0.72rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-text-dim)', marginBottom: '0.5rem' }}>
                      Content Type
                    </label>
                    <select
                      value={importType}
                      onChange={(e) => setImportType(e.target.value as 'monster' | 'item')}
                      className="fantasy-input"
                      style={{ width: '100%', maxWidth: '16rem' }}
                    >
                      <option value="monster">Bestiary (Monsters)</option>
                      <option value="item">Items</option>
                    </select>
                  </div>

                  <label style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    gap: '0.75rem', padding: '2rem', cursor: 'pointer', marginBottom: '1.25rem',
                    border: `2px dashed ${importFile ? 'var(--color-gold)' : 'rgba(124,92,191,0.25)'}`,
                    borderRadius: 10, background: importFile ? 'rgba(201,168,76,0.04)' : 'rgba(124,92,191,0.02)',
                    transition: 'border-color 0.2s ease, background 0.2s ease',
                  }}>
                    {importFile ? (
                      <>
                        <span style={{ fontSize: '1.5rem', opacity: 0.6 }}>📄</span>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'var(--color-gold)', letterSpacing: '0.05em' }}>{importFile.name}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)' }}>{(importFile.size / 1024).toFixed(1)} KB — Click to change</span>
                      </>
                    ) : (
                      <>
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>Drop a 5etools JSON file or click to browse</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-dim)' }}>Accepts .json files</span>
                      </>
                    )}
                    <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) { setImportFile(file); setImportResult(null); setImportError(null); }
                      e.target.value = '';
                    }} />
                  </label>

                  <button onClick={handleImport} disabled={!importFile || importing} className="btn-fantasy" style={{ opacity: !importFile || importing ? 0.5 : 1 }}>
                    {importing ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ width: 12, height: 12, borderRadius: '50%', border: '1.5px solid currentColor', borderTopColor: 'transparent', animation: 'rune-spin 0.8s linear infinite' }} />
                        Importing…
                      </span>
                    ) : 'Import Content'}
                  </button>

                  {importResult && (
                    <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 1rem', borderRadius: 8, background: 'rgba(61,184,122,0.08)', border: '1px solid rgba(61,184,122,0.3)', color: 'var(--color-success)', fontSize: '0.82rem' }}>
                      <span>✓</span> Imported {importResult.count} {importResult.type}{importResult.count !== 1 ? 's' : ''} successfully.
                    </div>
                  )}
                  {importError && (
                    <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 1rem', borderRadius: 8, background: 'rgba(224,82,82,0.08)', border: '1px solid rgba(224,82,82,0.3)', color: 'var(--color-danger)', fontSize: '0.82rem' }}>
                      <span>✕</span> {importError}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        {/* ─── RIGHT COLUMN (Sidebar) ──────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* ── Invite Code ────────────────────────────────────────────────────── */}
          <div className="lobby-invite-card animate-reveal-up delay-150">
            <span className="lobby-invite-label">{isDM ? 'Invite Code' : 'Your Code'}</span>
            <code className="lobby-invite-code">{campaign.inviteCode}</code>
            {isDM && (
              <button onClick={handleCopyInvite} className={inviteCopied ? 'btn-fantasy' : 'btn-fantasy-ghost'} style={{ fontSize: '0.72rem', padding: '0.4rem 0.8rem', whiteSpace: 'nowrap' }}>
                {inviteCopied ? '✓ Copied' : 'Copy'}
              </button>
            )}
          </div>

          {/* ── Quick Player List ──────────────────────────────────────────────── */}
          <div className="lobby-panel animate-reveal-up delay-250">
            <div className="lobby-panel-header">
              <div className="lobby-panel-title">
                <div className="lobby-panel-title-icon">⊕</div>
                <h3>Party <span className="count">({players.length})</span></h3>
              </div>
            </div>
            <div className="lobby-panel-body--flush" style={{ maxHeight: 300, overflowY: 'auto' }}>
              {players.map((p, i) => {
                const isOnline = presence.some(pr => pr.userId === p.userId);
                const isPlayerDm = p.userId === campaign.dmUserId;
                const isYou = p.userId === currentUserId;
                const displayName = p.username ?? p.userId.slice(0, 8);

                return (
                  <div
                    key={`${p.campaignId}-${p.userId}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.75rem',
                      padding: '0.75rem 1rem', borderBottom: '1px solid var(--color-border)',
                    }}
                  >
                    {/* Online dot */}
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                      background: isOnline ? 'var(--color-success)' : 'rgba(74,85,104,0.5)',
                      boxShadow: isOnline ? '0 0 6px var(--color-success)' : 'none',
                    }} />
                    
                    {/* Avatar */}
                    <div style={{
                      width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                      background: isPlayerDm ? 'rgba(124,92,191,0.15)' : 'rgba(201,168,76,0.08)',
                      border: `1px solid ${isPlayerDm ? 'rgba(124,92,191,0.35)' : 'rgba(201,168,76,0.2)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontFamily: 'var(--font-display)', fontSize: '0.8rem', fontWeight: 600,
                      color: isPlayerDm ? 'var(--color-primary-hover)' : 'var(--color-gold)',
                      overflow: 'hidden',
                    }}>
                      {p.portraitUrl ? (
                        <img src={p.portraitUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        displayName.charAt(0).toUpperCase()
                      )}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</span>
                        {isYou && <span style={{ fontSize: '0.58rem', color: 'var(--color-text-dim)', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--color-border)', borderRadius: 999, padding: '0.05rem 0.4rem' }}>you</span>}
                      </div>
                      <p style={{ fontSize: '0.68rem', color: 'var(--color-text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.characterName ?? 'No character'}
                      </p>
                    </div>

                    {/* Role badge */}
                    <span style={{
                      flexShrink: 0, padding: '0.15rem 0.5rem', borderRadius: 999,
                      fontSize: '0.6rem', fontFamily: 'var(--font-display)', letterSpacing: '0.08em',
                      background: isPlayerDm ? 'rgba(124,92,191,0.15)' : 'rgba(61,107,191,0.12)',
                      color: isPlayerDm ? 'var(--color-primary-hover)' : '#6b9ce0',
                      border: `1px solid ${isPlayerDm ? 'rgba(124,92,191,0.3)' : 'rgba(61,107,191,0.25)'}`,
                    }}>
                      {isPlayerDm ? 'DM' : 'Player'}
                    </span>

                    {/* Transfer DM button */}
                    {isDM && !isPlayerDm && !isYou && (
                      <button
                        onClick={() => handleTransferDm(p.userId, displayName)}
                        disabled={transferDmMutation.isPending}
                        className="btn-fantasy-ghost"
                        style={{ fontSize: '0.62rem', padding: '0.25rem 0.5rem' }}
                      >
                        Make DM
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── Create Map Modal ───────────────────────────────────────────────────── */}
      {showCreateMap && (
        <CreateMapModal
          onSubmit={handleCreateMap}
          onCancel={() => setShowCreateMap(false)}
          isPending={createMapMutation.isPending}
          isError={createMapMutation.isError}
        />
      )}
    </div>
  );
}
