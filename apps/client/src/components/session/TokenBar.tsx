// ---------------------------------------------------------------------------
// TokenBar — DM-only horizontal token palette with drag-and-drop
//
// Slides up from the bottom SessionDock when the "Tokens" dock button is active.
// Displays circular token icons in a scrollable horizontal row.  The DM drags
// a token circle from the bar onto the PixiJS MapCanvas to spawn it.
//
// Three category tabs:
//   Creatures — NPC/monster presets (from tokenPresets.ts)
//   Players   — Campaign player characters (draggable circles with portrait/initials)
//   Objects   — Environmental object presets
// ---------------------------------------------------------------------------

import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import type { CampaignPlayer, TokenType } from '@nomenomen/shared';
import type { CanvasToken } from '../map/types';
import { CREATURE_PRESETS, OBJECT_PRESETS, type TokenPreset } from './tokenPresets';
import { CREATURE_SIZE_PRESETS, type CreatureSizeValue } from './DmTokenPanel';

// ── Drag-and-drop data format ──────────────────────────────────────────────

/** JSON payload stored in dataTransfer during drag. */
export interface TokenDragData {
  source: 'token-bar';
  /**
   * ID of the token preset (e.g. 'goblin') — present for NPC/object presets.
   * Used by MapPage to generate the SVG data URL for the token's imageUrl.
   */
  presetId?: string;
  /**
   * Pre-computed image URL to use for the token.
   * For character tokens: the character's portraitUrl (if available).
   * For preset tokens: populated by MapPage from presetId via presetToImageUrl().
   */
  imageUrl?: string;
  label: string;
  tokenType: TokenType;
  width: number;
  height: number;
  /** Present only for player-character tokens. */
  characterId?: string;
  /** Preset icon colour (used for visual feedback). */
  iconColor?: string;
}

export const TOKEN_DRAG_MIME = 'application/x-token-bar';

// ── Helpers ────────────────────────────────────────────────────────────────

function sizeToGrid(size: CreatureSizeValue): { width: number; height: number } {
  const preset = CREATURE_SIZE_PRESETS.find((s) => s.value === size);
  return { width: preset?.width ?? 1, height: preset?.height ?? 1 };
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// ── Props ──────────────────────────────────────────────────────────────────

export interface TokenBarProps {
  /** Campaign player list (non-DM players shown in Players tab). */
  players: CampaignPlayer[];
  /** Tokens currently on the map. */
  tokens: CanvasToken[];
  /** Called to remove a token from the map (for player "already placed" actions). */
  onRemoveToken: (tokenId: string) => void;
  /** Called to place a player character token at the map center (click-to-place). */
  onPlacePlayer?: (player: CampaignPlayer) => void;
  /** Whether a token creation is currently in-flight. */
  isCreating?: boolean;
}

// ── Tab definition ─────────────────────────────────────────────────────────

type BarTab = 'creatures' | 'players' | 'objects';

const TAB_LABELS: { id: BarTab; label: string }[] = [
  { id: 'creatures', label: 'Creatures' },
  { id: 'players', label: 'Players' },
  { id: 'objects', label: 'Objects' },
];

// ── Component ──────────────────────────────────────────────────────────────

export function TokenBar({ players, tokens, onRemoveToken, onPlacePlayer, isCreating }: TokenBarProps) {
  const [activeTab, setActiveTab] = useState<BarTab>('creatures');
  const [search, setSearch] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // ── Scroll helpers ─────────────────────────────────────────────────────

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollIndicators = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollIndicators();
    el.addEventListener('scroll', updateScrollIndicators, { passive: true });
    const obs = new ResizeObserver(updateScrollIndicators);
    obs.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollIndicators);
      obs.disconnect();
    };
  }, [updateScrollIndicators, activeTab, search]);

  const scrollBy = useCallback((delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  // Horizontal mouse-wheel scroll
  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (!scrollRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      scrollRef.current.scrollLeft += e.deltaY;
    }
  }, []);

  // Reset scroll when switching tabs or searching
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  }, [activeTab, search]);

  // ── Filtered presets ───────────────────────────────────────────────────

  const filteredPresets = useMemo(() => {
    const q = search.toLowerCase().trim();
    let presets: TokenPreset[] = [];
    if (activeTab === 'creatures') presets = CREATURE_PRESETS;
    if (activeTab === 'objects') presets = OBJECT_PRESETS;
    if (!q) return presets;
    return presets.filter(
      (p) => p.label.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
    );
  }, [activeTab, search]);

  // ── Non-DM players ────────────────────────────────────────────────────

  const nonDmPlayers = useMemo(() => players.filter((p) => p.role !== 'dm'), [players]);

  // ── Token count badge ─────────────────────────────────────────────────

  const tokenCount = tokens.length;

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="w-[min(900px,calc(100vw-2rem))]">
      <div
        className="rounded-b-xl border border-t-0 border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl backdrop-blur-sm"
        style={{ animation: 'tokenBarSlideDown 200ms ease-out' }}
      >
        {/* ── Header ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 border-b border-[var(--color-border)] px-3 py-1.5">
          {/* Tabs */}
          <div className="flex gap-0.5">
            {TAB_LABELS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide transition-all duration-150 ${
                  activeTab === tab.id
                    ? 'bg-[var(--color-primary)] text-white shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Spacer */}
          <div className="flex-1" />

          {/* Search (only for creature/object tabs) */}
          {activeTab !== 'players' && (
            <input
              type="text"
              placeholder="Search tokens…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-36 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-[11px] outline-none transition-all focus:w-44 focus:ring-1 focus:ring-[var(--color-primary)]"
            />
          )}

          {/* Token count */}
          <span className="text-[10px] text-[var(--color-text-muted)]">{tokenCount} on map</span>
        </div>

        {/* ── Scrollable token row ───────────────────────────────────── */}
        <div className="relative">
          {/* Left scroll arrow */}
          {canScrollLeft && (
            <button
              onClick={() => scrollBy(-200)}
              className="absolute left-0 top-0 z-10 flex h-full w-8 items-center justify-center bg-gradient-to-r from-[var(--color-surface)] to-transparent text-[var(--color-text-muted)] transition-opacity hover:text-[var(--color-text)]"
              aria-label="Scroll left"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          )}

          {/* Right scroll arrow */}
          {canScrollRight && (
            <button
              onClick={() => scrollBy(200)}
              className="absolute right-0 top-0 z-10 flex h-full w-8 items-center justify-center bg-gradient-to-l from-[var(--color-surface)] to-transparent text-[var(--color-text-muted)] transition-opacity hover:text-[var(--color-text)]"
              aria-label="Scroll right"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          )}

          <div
            ref={scrollRef}
            onWheel={handleWheel}
            className="flex gap-2 overflow-x-auto px-3 py-3 scrollbar-thin"
            style={{ scrollBehavior: 'smooth' }}
          >
            {/* Creature / Object presets */}
            {activeTab !== 'players' && (
              <>
                {filteredPresets.length === 0 ? (
                  <p className="flex w-full items-center justify-center py-4 text-[11px] text-[var(--color-text-muted)]">
                    No tokens match your search.
                  </p>
                ) : (
                  filteredPresets.map((preset) => (
                    <PresetTokenItem key={preset.id} preset={preset} />
                  ))
                )}
              </>
            )}

            {/* Players */}
            {activeTab === 'players' && (
              <>
                {nonDmPlayers.length === 0 ? (
                  <p className="flex w-full items-center justify-center py-4 text-[11px] text-[var(--color-text-muted)]">
                    No players in the lobby yet.
                  </p>
                ) : (
                  nonDmPlayers.map((player) => (
                    <PlayerTokenItem
                      key={player.userId}
                      player={player}
                      tokens={tokens}
                      onRemoveToken={onRemoveToken}
                      onPlacePlayer={onPlacePlayer}
                      isCreating={isCreating}
                    />
                  ))
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Inline CSS keyframes (scoped via animation name) ──────────── */}
      <style>{`
        @keyframes tokenBarSlideDown {
          from { opacity: 0; transform: translateY(-12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .scrollbar-thin::-webkit-scrollbar { height: 4px; }
        .scrollbar-thin::-webkit-scrollbar-track { background: transparent; }
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: var(--color-border); border-radius: 4px;
        }
        .scrollbar-thin::-webkit-scrollbar-thumb:hover { background: var(--color-text-muted); }
        .scrollbar-thin { scrollbar-width: thin; scrollbar-color: var(--color-border) transparent; }
      `}</style>
    </div>
  );
}

// ── Preset token circle ────────────────────────────────────────────────────

interface PresetTokenItemProps {
  preset: TokenPreset;
}

function PresetTokenItem({ preset }: PresetTokenItemProps) {
  const { width, height } = sizeToGrid(preset.defaultSize);

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      // Include presetId so MapPage can generate the SVG data URL on drop.
      // We do NOT pre-compute the data URL here to keep the drag handler fast
      // and avoid blocking the browser's drag-start event.
      const data: TokenDragData = {
        source: 'token-bar',
        presetId: preset.id,
        label: preset.label,
        tokenType: preset.tokenType,
        width,
        height,
        iconColor: preset.iconColor,
      };
      e.dataTransfer.setData(TOKEN_DRAG_MIME, JSON.stringify(data));
      e.dataTransfer.effectAllowed = 'copy';

      // Custom drag ghost — circle showing the first letter of the label
      const ghost = document.createElement('div');
      ghost.style.cssText = `
        width: 48px; height: 48px; border-radius: 50%;
        background: ${preset.iconColor}33;
        border: 2px solid ${preset.iconColor};
        display: flex; align-items: center; justify-content: center;
        font-size: 22px; color: ${preset.iconColor};
        position: fixed; top: -100px; left: -100px;
        pointer-events: none;
      `;
      ghost.textContent = preset.label[0] ?? '?';
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 24, 24);
      requestAnimationFrame(() => {
        document.body.removeChild(ghost);
      });
    },
    [preset, width, height],
  );

  const Icon = preset.icon;

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      title={`${preset.label} — ${preset.description}`}
      className="group flex flex-shrink-0 cursor-grab flex-col items-center gap-1 active:cursor-grabbing"
    >
      {/* Circle */}
      <div
        className="flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 transition-all duration-150 group-hover:scale-110 group-hover:shadow-lg"
        style={{
          borderColor: preset.iconColor,
          backgroundColor: `${preset.iconColor}1a`,
          boxShadow: `0 0 0 0 ${preset.iconColor}00`,
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLDivElement).style.boxShadow =
            `0 0 12px 2px ${preset.iconColor}40`;
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLDivElement).style.boxShadow = `0 0 0 0 ${preset.iconColor}00`;
        }}
      >
        <Icon size={26} color={preset.iconColor} />
      </div>
      {/* Label */}
      <span className="max-w-[56px] truncate text-center text-[9px] leading-tight text-[var(--color-text-muted)] group-hover:text-[var(--color-text)]">
        {preset.label}
      </span>
    </div>
  );
}

// ── Player token circle ────────────────────────────────────────────────────

interface PlayerTokenItemProps {
  player: CampaignPlayer;
  tokens: CanvasToken[];
  onRemoveToken: (tokenId: string) => void;
  onPlacePlayer?: (player: CampaignPlayer) => void;
  isCreating?: boolean;
}

const PLAYER_COLOR = '#5b8dd9';

function PlayerTokenItem({ player, tokens, onRemoveToken, onPlacePlayer, isCreating }: PlayerTokenItemProps) {
  const hasCharacter = Boolean(player.characterId);
  const existingToken = hasCharacter
    ? tokens.find((t) => t.characterId === player.characterId)
    : undefined;

  const displayName = player.characterName ?? player.username ?? 'Player';
  const initials = getInitials(displayName);
  const portrait = player.portraitUrl ?? null;

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      if (!hasCharacter || existingToken) {
        e.preventDefault();
        return;
      }
      const data: TokenDragData = {
        source: 'token-bar',
        label: displayName,
        tokenType: 'character',
        width: 1,
        height: 1,
        characterId: player.characterId!,
        iconColor: PLAYER_COLOR,
        // Pass portrait URL so MapPage can set it as the token's imageUrl
        imageUrl: portrait ?? undefined,
      };
      e.dataTransfer.setData(TOKEN_DRAG_MIME, JSON.stringify(data));
      e.dataTransfer.effectAllowed = 'copy';

      // Ghost drag image
      const ghost = document.createElement('div');
      if (portrait) {
        ghost.style.cssText = `
          width: 48px; height: 48px; border-radius: 50%;
          border: 2px solid ${PLAYER_COLOR};
          overflow: hidden;
          position: fixed; top: -100px; left: -100px;
          pointer-events: none;
        `;
        const img = document.createElement('img');
        img.src = portrait;
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
        ghost.appendChild(img);
      } else {
        ghost.style.cssText = `
          width: 48px; height: 48px; border-radius: 50%;
          background: ${PLAYER_COLOR}33;
          border: 2px solid ${PLAYER_COLOR};
          display: flex; align-items: center; justify-content: center;
          font-size: 14px; font-weight: bold; color: ${PLAYER_COLOR};
          position: fixed; top: -100px; left: -100px;
          pointer-events: none;
        `;
        ghost.textContent = initials;
      }
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 24, 24);
      requestAnimationFrame(() => {
        document.body.removeChild(ghost);
      });
    },
    [hasCharacter, existingToken, displayName, player.characterId, initials, portrait],
  );

  const isDraggable = hasCharacter && !existingToken;

  const handleClick = useCallback(() => {
    if (existingToken) {
      onRemoveToken(existingToken.id);
    } else if (hasCharacter && onPlacePlayer) {
      onPlacePlayer(player);
    }
  }, [existingToken, hasCharacter, onRemoveToken, onPlacePlayer, player]);

  return (
    <div
      draggable={isDraggable}
      onDragStart={handleDragStart}
      title={
        !hasCharacter
          ? `${displayName} — No character assigned`
          : existingToken
            ? `${displayName} — On map at (${existingToken.x}, ${existingToken.y}). Click to remove.`
            : `${displayName} — Drag onto map, or click to place at center`
      }
      className={`group flex flex-shrink-0 flex-col items-center gap-1 ${
        isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
      onContextMenu={(e) => {
        if (existingToken) {
          e.preventDefault();
          onRemoveToken(existingToken.id);
        }
      }}
    >
      {/* Circle */}
      <div className="relative">
        <div
          className={`h-[52px] w-[52px] overflow-hidden rounded-full border-2 transition-all duration-150 ${
            isDraggable ? 'group-hover:scale-110 group-hover:shadow-lg' : ''
          } ${!hasCharacter ? 'opacity-40' : ''}`}
          style={{
            borderColor: PLAYER_COLOR,
            backgroundColor: existingToken ? `${PLAYER_COLOR}30` : `${PLAYER_COLOR}1a`,
          }}
        >
          {portrait ? (
            /* Character portrait image */
            <img
              src={portrait}
              alt={displayName}
              className="h-full w-full object-cover"
              onError={(e) => {
                // On broken image, hide it and let the initials fallback show
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            /* Initials fallback */
            <div className="flex h-full w-full items-center justify-center">
              <span className="select-none text-sm font-bold" style={{ color: PLAYER_COLOR }}>
                {initials}
              </span>
            </div>
          )}
        </div>

        {/* On-map indicator */}
        {existingToken && (
          <div className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--color-surface)] bg-green-500" />
        )}
      </div>

      {/* Label */}
      <span
        className={`max-w-[56px] truncate text-center text-[9px] leading-tight ${
          !hasCharacter
            ? 'text-[var(--color-text-muted)] opacity-50'
            : 'text-[var(--color-text-muted)] group-hover:text-[var(--color-text)]'
        }`}
      >
        {displayName}
      </span>

      {/* Place / Remove action button */}
      {hasCharacter && (
        <button
          onClick={handleClick}
          disabled={!existingToken && isCreating}
          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition-all ${
            existingToken
              ? 'border border-red-700/50 text-red-400 hover:bg-red-900/20'
              : 'border border-[var(--color-primary)]/50 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed'
          }`}
        >
          {existingToken ? '✕' : '+'}
        </button>
      )}
    </div>
  );
}
