// ---------------------------------------------------------------------------
// Session layout shared types — Milestones 3-4
// ---------------------------------------------------------------------------

import type { Character } from '../../types';

// ── NPC Status ────────────────────────────────────────────────────────────────

/**
 * Disposition of an NPC token — affects border colour in the initiative panel.
 * Stored in the token's `conditions` array as "npc_status:friendly" etc.
 */
export type NpcStatus = 'friendly' | 'neutral' | 'enemy';

export const NPC_STATUS_COLORS: Record<NpcStatus, string> = {
  friendly: '#2da855',
  neutral: '#888888',
  enemy: '#e05252',
};

/** Extract NPC status from a conditions array (returns 'enemy' as default for NPCs). */
export function getNpcStatus(conditions: string[]): NpcStatus {
  const tag = conditions.find((c) => c.startsWith('npc_status:'));
  if (!tag) return 'enemy';
  const val = tag.split(':')[1];
  if (val === 'friendly' || val === 'enemy' || val === 'neutral') return val;
  return 'enemy';
}

/** Replace any existing npc_status tag in conditions array. */
export function setNpcStatus(conditions: string[], status: NpcStatus): string[] {
  return [...conditions.filter((c) => !c.startsWith('npc_status:')), `npc_status:${status}`];
}

// ── Initiative ───────────────────────────────────────────────────────────────

/** Entry in the initiative tracker (can be PC, NPC, or monster). */
export interface InitiativeEntry {
  id: string;
  /** Display name (character name or custom label). */
  name: string;
  /** Initiative roll result. */
  initiative: number;
  /** Remaining HP. */
  hpCurrent: number;
  /** Max HP. */
  hpMax: number;
  /** Temporary HP (player-set, shown to all). */
  hpTemp?: number;
  /** Armor class. */
  ac: number;
  /** Whether it is the active turn. */
  isActive: boolean;
  /** Whether the entry belongs to the current player. */
  isPlayer: boolean;
  /** Optional token/portrait URL. */
  portraitUrl?: string | null;
  /** Conditions applied (short labels). */
  conditions?: string[];
  /** CSS hex colour for the avatar circle (derived from token type or preset). */
  color?: string;
  /** NPC disposition (friendly/neutral/enemy) derived from conditions. */
  npcStatus?: NpcStatus;
}

// ── Party ────────────────────────────────────────────────────────────────────

/** Compact party member summary shown in the left sidebar. */
export interface PartyMember {
  /** Stable identifier — the campaign player's userId. */
  id: string;
  /** The character assigned to this player in the campaign (may be null). */
  characterId?: string | null;
  /** The player's username (account display name). */
  playerName: string;
  /** The character's name (or null when no character is assigned). */
  characterName: string | null;
  /** @deprecated use playerName / characterName instead */
  name: string;
  className: string;
  level: number;
  hpCurrent: number;
  hpMax: number;
  hpTemp?: number;
  ac: number;
  initiativeBonus: number;
  portraitUrl?: string | null;
  /** Whether this member belongs to the current user. */
  isOwn: boolean;
  /** Whether this entry represents the campaign's DM. */
  isDm?: boolean;
}

// ── Chat ─────────────────────────────────────────────────────────────────────

export type ChatTab = 'chat' | 'combat' | 'rolls';

/** Local session chat message (distinct from the shared ChatMessage from realtime types). */
export interface SessionChatMessage {
  id: string;
  author: string;
  /** ISO-8601 */
  timestamp: string;
  content: string;
  type: 'ooc' | 'ic' | 'system' | 'roll';
  /** For roll messages — dice notation and result breakdown. */
  rollDetails?: {
    notation: string;
    rolls: number[];
    total: number;
    modifier: number;
    /** Original die groups — present for advantage/disadvantage rolls with keptIndex. */
    diceGroups?: Array<{ count: number; sides: number; results: number[]; keptIndex?: number }>;
  };
  /**
   * Client-generated ID used to match an optimistic local message against its
   * server echo.  Present on optimistic messages and on the corresponding
   * server broadcast when the server echoes the message back.
   * When a server message with a matching `pendingId` arrives, the local
   * optimistic copy is removed without any time-window heuristic.
   */
  pendingId?: string;
}

// ── DM Toolbar ───────────────────────────────────────────────────────────────

export type DmTool = 'select' | 'wall' | 'fog' | 'light' | 'eraser' | 'ping' | 'grid';

export interface DmToolbarState {
  activeTool: DmTool;
  onToolChange: (tool: DmTool) => void;
}

// ── Right panel tabs ─────────────────────────────────────────────────────────

export type RightPanelTab = 'sheet' | 'inventory' | 'spells';

// ── Overlay panel identifiers ─────────────────────────────────────────────────

/** Identifies which floating overlay panels can be open at once. */
export type OverlayPanelId =
  | 'party' // Party list + initiative (all users)
  | 'sheet' // Character sheet / party sheet (all users)
  | 'chat' // Chat + dice roller (all users)
  | 'maps' // Map switcher (DM only)
  | 'tokens' // Token spawner/manager (DM only)
  | 'grid' // Grid settings (DM only)
  | 'bestiary' // Bestiary/monster browser (DM only)
  | 'shop'; // Item shop (all users — DM manages, players buy)

// ── Session context shared across sub-components ─────────────────────────────

export interface SessionInfo {
  campaignId: string;
  /** Active map ID — may be null when no map is set yet for the session. */
  mapId: string | null;
  campaignName: string;
  mapName: string;
  /** User is the DM of this session. */
  isDm: boolean;
  /** Current user ID. */
  userId: string;
}
