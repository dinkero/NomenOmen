 // ---------------------------------------------------------------------------
// DmTokenPanel — DM-only floating panel for spawning player & NPC/mob tokens
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';
import type { CampaignPlayer, TokenType, CreateTokenInput } from '@nomenomen/shared';
import type { CanvasToken } from '../map/types';

// ── D&D 5e creature-size presets ───────────────────────────────────────────

export const CREATURE_SIZE_PRESETS = [
  { label: 'Tiny',        value: 'tiny',        width: 1, height: 1 },
  { label: 'Small',       value: 'small',       width: 1, height: 1 },
  { label: 'Medium',      value: 'medium',      width: 1, height: 1 },
  { label: 'Large',       value: 'large',       width: 2, height: 2 },
  { label: 'Huge',        value: 'huge',        width: 3, height: 3 },
  { label: 'Gargantuan',  value: 'gargantuan',  width: 4, height: 4 },
] as const;

export type CreatureSizeValue = (typeof CREATURE_SIZE_PRESETS)[number]['value'];

// ── Props ──────────────────────────────────────────────────────────────────

export interface DmTokenPanelProps {
  /** Campaign player list (including DM). */
  players: CampaignPlayer[];
  /** Tokens currently on the map. */
  tokens: CanvasToken[];
  /** Called to create a token via the API. */
  onCreateToken: (input: CreateTokenInput) => void;
  /** Called to remove a token from the map. */
  onRemoveToken: (tokenId: string) => void;
  /** Whether a token creation is currently in-flight. */
  isCreating?: boolean;
}

// ── Component ──────────────────────────────────────────────────────────────

type PanelTab = 'players' | 'npcs';

/**
 * Floating panel for DMs to:
 *  - Place / remove player-character tokens on the map
 *  - Spawn NPC / mob tokens with name, type, optional image, and size preset
 */
export function DmTokenPanel({
  players,
  tokens,
  onCreateToken,
  onRemoveToken,
  isCreating = false,
}: DmTokenPanelProps) {
  // The panel is mounted/unmounted externally by the dock 🎭 Tokens button.
  // No internal open/close state needed — always show content when mounted.
  const [activeTab, setActiveTab] = useState<PanelTab>('players');

  // ── NPC spawn form state ─────────────────────────────────────────────────
  const [npcName, setNpcName] = useState('');
  const [npcType, setNpcType] = useState<TokenType>('npc');
  const [npcSize, setNpcSize] = useState<CreatureSizeValue>('medium');
  const [npcImageUrl, setNpcImageUrl] = useState('');
  const [npcX, setNpcX] = useState(5);
  const [npcY, setNpcY] = useState(5);

  // All non-DM players (regardless of character assignment).
  // Players without an assigned character are shown but the Place button is
  // disabled — this ensures the DM can see who is in the lobby even before
  // characters are assigned.
  const nonDmPlayers = players.filter((p) => p.role !== 'dm');

  if (import.meta.env.DEV && players.length > 0) {
    console.debug('[DmTokenPanel] players:', players.map((p) => ({
      userId: p.userId,
      username: p.username,
      role: p.role,
      characterId: p.characterId,
      characterName: p.characterName,
    })));
  }

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handlePlacePlayer = useCallback(
    (player: CampaignPlayer) => {
      // Guard: should only be called when characterId is set (button is disabled otherwise)
      if (!player.characterId) return;
      const input: CreateTokenInput = {
        characterId: player.characterId,
        tokenType: 'character',
        label: player.characterName ?? player.username ?? 'Player',
        x: 5,
        y: 5,
        width: 1,
        height: 1,
      };
      // Include portrait URL so the token renders with the player's image
      if (player.portraitUrl) {
        input.imageUrl = player.portraitUrl;
      }
      onCreateToken(input);
    },
    [onCreateToken],
  );

  const handleSpawnNpc = useCallback(() => {
    const trimmedName = npcName.trim();
    if (!trimmedName) return;

    const sizePreset = CREATURE_SIZE_PRESETS.find((s) => s.value === npcSize)!;

    const input: CreateTokenInput = {
      tokenType: npcType,
      label: trimmedName,
      x: npcX,
      y: npcY,
      width: sizePreset.width,
      height: sizePreset.height,
    };

    const trimmedUrl = npcImageUrl.trim();
    if (trimmedUrl) {
      input.imageUrl = trimmedUrl;
    }

    onCreateToken(input);

    // Reset form (keep size/type for repeated spawns of same kind)
    setNpcName('');
    setNpcImageUrl('');
  }, [npcName, npcType, npcSize, npcImageUrl, npcX, npcY, onCreateToken]);

  // ── NPC tokens on the map (for remove list) ─────────────────────────────
  const npcTokensOnMap = tokens.filter(
    (t) => t.tokenType === 'npc' || t.tokenType === 'object',
  );

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    // The panel expands upward from the bottom dock — anchored to bottom-10
    // (just above the SessionDock bar). The dock's 🎭 Tokens button mounts /
    // unmounts this component, so no internal toggle is needed.
    <div className="absolute bottom-10 left-2 z-20">
      <div className="mb-1 min-w-[260px] max-w-[300px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl">
        {/* ── Panel header ──────────────────────────────────────────────── */}
        <div className="flex items-center border-b border-[var(--color-border)] px-3 py-1.5">
          <span className="mr-1.5 text-sm">🎭</span>
          <span className="flex-1 text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">
            Tokens
          </span>
          <span className="text-[10px] text-[var(--color-text-muted)]">
            {tokens.length} on map
          </span>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────── */}
        <div className="flex border-b border-[var(--color-border)]">
          <button
            onClick={() => setActiveTab('players')}
            className={`flex-1 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition ${
              activeTab === 'players'
                ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            Players
          </button>
          <button
            onClick={() => setActiveTab('npcs')}
            className={`flex-1 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition ${
              activeTab === 'npcs'
                ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            NPCs / Mobs
          </button>
        </div>

        <div className="p-2">
          {/* ── Players tab ───────────────────────────────────────── */}
          {activeTab === 'players' && (
            <PlayerTokenSection
              players={nonDmPlayers}
              tokens={tokens}
              onPlace={handlePlacePlayer}
              onRemove={onRemoveToken}
              isCreating={isCreating}
            />
          )}

          {/* ── NPCs / Mobs tab ──────────────────────────────────── */}
          {activeTab === 'npcs' && (
            <div className="space-y-3">
              {/* Spawn form */}
              <NpcSpawnForm
                name={npcName}
                onNameChange={setNpcName}
                tokenType={npcType}
                onTokenTypeChange={setNpcType}
                size={npcSize}
                onSizeChange={setNpcSize}
                imageUrl={npcImageUrl}
                onImageUrlChange={setNpcImageUrl}
                x={npcX}
                onXChange={setNpcX}
                y={npcY}
                onYChange={setNpcY}
                onSpawn={handleSpawnNpc}
                isCreating={isCreating}
              />

              {/* Active NPC tokens on map */}
              {npcTokensOnMap.length > 0 && (
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                    On Map ({npcTokensOnMap.length})
                  </p>
                  <div className="max-h-[140px] space-y-0.5 overflow-y-auto">
                    {npcTokensOnMap.map((tok) => (
                      <div
                        key={tok.id}
                        className="flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-[var(--color-surface-alt)]"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-xs">
                            {tok.label}
                          </span>
                          <span className="text-[10px] text-[var(--color-text-muted)]">
                            ({tok.x},{tok.y}) {tok.width}×{tok.height}
                          </span>
                        </div>
                        <button
                          onClick={() => onRemoveToken(tok.id)}
                          className="shrink-0 rounded border border-red-700/50 px-1.5 py-0.5 text-[10px] text-red-400 hover:bg-red-900/20"
                          title="Remove token"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Player token sub-section ───────────────────────────────────────────────

interface PlayerTokenSectionProps {
  players: CampaignPlayer[];
  tokens: CanvasToken[];
  onPlace: (player: CampaignPlayer) => void;
  onRemove: (tokenId: string) => void;
  isCreating: boolean;
}

function PlayerTokenSection({
  players,
  tokens,
  onPlace,
  onRemove,
  isCreating,
}: PlayerTokenSectionProps) {
  if (players.length === 0) {
    return (
      <p className="py-2 text-center text-[11px] text-[var(--color-text-muted)]">
        No players in the lobby yet.
      </p>
    );
  }

  return (
    <div>
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        Player Characters
      </p>
      {players.map((player) => {
        const hasCharacter = Boolean(player.characterId);
        // Only search for an existing token if the player has a character
        const existingToken = hasCharacter
          ? tokens.find((t) => t.characterId === player.characterId)
          : undefined;

        return (
          <div
            key={player.userId}
            className="mb-1 flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-[var(--color-surface-alt)]"
          >
            <div className="min-w-0 flex-1">
              <span className={`block truncate text-xs font-medium ${!hasCharacter ? 'opacity-50' : ''}`}>
                {player.characterName ?? player.username ?? 'Player'}
              </span>
              {existingToken && (
                <span className="text-[10px] text-[var(--color-text-muted)]">
                  at ({existingToken.x},{existingToken.y})
                </span>
              )}
              {!hasCharacter && (
                <span className="block text-[9px] text-[var(--color-text-muted)] opacity-60">
                  No character assigned
                </span>
              )}
            </div>
            {existingToken ? (
              <button
                onClick={() => onRemove(existingToken.id)}
                className="shrink-0 rounded border border-red-700/50 px-1.5 py-0.5 text-[10px] text-red-400 hover:bg-red-900/20"
                title="Remove token from map"
              >
                ✕ Remove
              </button>
            ) : (
              <button
                onClick={() => hasCharacter ? onPlace(player) : undefined}
                disabled={isCreating || !hasCharacter}
                className="shrink-0 rounded border border-[var(--color-primary)]/50 px-1.5 py-0.5 text-[10px] text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed"
                title={hasCharacter ? 'Place token on map at (5,5)' : 'Player has not assigned a character yet'}
              >
                + Place
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── NPC / Mob spawn form ───────────────────────────────────────────────────

interface NpcSpawnFormProps {
  name: string;
  onNameChange: (v: string) => void;
  tokenType: TokenType;
  onTokenTypeChange: (v: TokenType) => void;
  size: CreatureSizeValue;
  onSizeChange: (v: CreatureSizeValue) => void;
  imageUrl: string;
  onImageUrlChange: (v: string) => void;
  x: number;
  onXChange: (v: number) => void;
  y: number;
  onYChange: (v: number) => void;
  onSpawn: () => void;
  isCreating: boolean;
}

function NpcSpawnForm({
  name,
  onNameChange,
  tokenType,
  onTokenTypeChange,
  size,
  onSizeChange,
  imageUrl,
  onImageUrlChange,
  x,
  onXChange,
  y,
  onYChange,
  onSpawn,
  isCreating,
}: NpcSpawnFormProps) {
  const sizePreset = CREATURE_SIZE_PRESETS.find((s) => s.value === size)!;

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        Spawn Token
      </p>

      {/* Name */}
      <input
        type="text"
        placeholder="Token name (e.g. Goblin)"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSpawn();
        }}
      />

      {/* Type + Size row */}
      <div className="flex gap-2">
        <select
          value={tokenType}
          onChange={(e) => onTokenTypeChange(e.target.value as TokenType)}
          className="flex-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          title="Token type"
        >
          <option value="npc">NPC</option>
          <option value="object">Object</option>
        </select>

        <select
          value={size}
          onChange={(e) => onSizeChange(e.target.value as CreatureSizeValue)}
          className="flex-1 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          title="Creature size"
        >
          {CREATURE_SIZE_PRESETS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label} ({s.width}×{s.height})
            </option>
          ))}
        </select>
      </div>

      {/* Position row */}
      <div className="flex items-center gap-2">
        <label className="text-[10px] text-[var(--color-text-muted)]">Pos:</label>
        <input
          type="number"
          min={0}
          value={x}
          onChange={(e) => onXChange(Math.max(0, Number(e.target.value)))}
          className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          title="Grid X"
        />
        <span className="text-[10px] text-[var(--color-text-muted)]">,</span>
        <input
          type="number"
          min={0}
          value={y}
          onChange={(e) => onYChange(Math.max(0, Number(e.target.value)))}
          className="w-14 rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
          title="Grid Y"
        />
        <span className="text-[10px] text-[var(--color-text-muted)]">
          {sizePreset.width}×{sizePreset.height} cells
        </span>
      </div>

      {/* Image URL (optional) */}
      <input
        type="text"
        placeholder="Image URL (optional)"
        value={imageUrl}
        onChange={(e) => onImageUrlChange(e.target.value)}
        className="w-full rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-primary)]"
      />

      {/* Spawn button */}
      <button
        onClick={onSpawn}
        disabled={!name.trim() || isCreating}
        className="w-full rounded bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {isCreating ? 'Spawning…' : '🎲 Spawn Token'}
      </button>
    </div>
  );
}
