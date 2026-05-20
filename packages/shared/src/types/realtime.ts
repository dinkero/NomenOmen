// ---------------------------------------------------------------------------
// Realtime / WebSocket / Chat / Dice domain types — Milestones 3-4
// ---------------------------------------------------------------------------

import type { MapToken, FogRegion, Wall, LightSource, TerrainZone, Point } from './map.js';
import type { CampaignPlayer } from './campaign.js';

// ── Chat ───────────────────────────────────────────────────────────────────

/** Chat message types. */
export type ChatMessageType = 'text' | 'dice_roll' | 'emote' | 'system' | 'whisper';

export interface ChatMessage {
  id: string;
  campaignId: string;
  /** Map context (null = campaign-wide chat). */
  mapId: string | null;
  userId: string;
  username: string;
  type: ChatMessageType;
  /** The text or formatted content of the message. */
  content: string;
  /** If type === 'whisper', the target userId(s). */
  whisperTo: string[];
  /** Attached dice roll result, if any. */
  diceRoll: DiceRollResult | null;
  createdAt: string; // ISO-8601
  /**
   * Client-generated correlation ID for optimistic-message reconciliation.
   * The sender includes this in the `chat:message` payload; the server echoes
   * it back in the broadcast so the sender can drop its optimistic local copy.
   * Absent on messages sent by other clients (they never see the pending ID).
   */
  pendingId?: string;
}

// ── Dice ───────────────────────────────────────────────────────────────────

/** A single die in a roll expression (e.g. 2d6 → count=2, sides=6). */
export interface DieGroup {
  count: number;
  sides: number;
  /** Individual results for each die rolled. */
  results: number[];
  /**
   * Index into `results` of the die that was kept for the total.
   * Present only when a keep-highest (kh) or keep-lowest (kl) filter was applied
   * (e.g. advantage/disadvantage rolls like "2d20kh1").
   * When set, only `results[keptIndex]` contributes to the total.
   */
  keptIndex?: number;
}

/** Full result of evaluating a dice expression like "2d20+5". */
export interface DiceRollResult {
  /** Original expression string (e.g. '2d6+3'). */
  expression: string;
  /** Parsed die groups. */
  dice: DieGroup[];
  /** Flat modifier applied after summing dice. */
  modifier: number;
  /** Final computed total. */
  total: number;
}

export interface DiceRollInput {
  /** Expression string to evaluate (e.g. '1d20+5'). */
  expression: string;
}

// ── WebSocket event name constants ─────────────────────────────────────────

/**
 * All websocket event names used between client ↔ server.
 * Using a const object so values can be used as both types and runtime strings.
 */
export const WS_EVENTS = {
  // ── Connection / room management ─────────────────────────────────────
  JOIN_CAMPAIGN: 'campaign:join',
  LEAVE_CAMPAIGN: 'campaign:leave',
  JOIN_MAP: 'map:join',
  LEAVE_MAP: 'map:leave',

  // ── Full-state sync (sent on join / reconnect) ───────────────────────
  MAP_STATE: 'map:state',

  // ── Token events ─────────────────────────────────────────────────────
  TOKEN_CREATE: 'token:create',
  TOKEN_UPDATE: 'token:update',
  TOKEN_DELETE: 'token:delete',
  TOKEN_MOVE: 'token:move',

  // ── Fog events ───────────────────────────────────────────────────────
  FOG_CREATE: 'fog:create',
  FOG_UPDATE: 'fog:update',
  FOG_DELETE: 'fog:delete',

  // ── Wall events ──────────────────────────────────────────────────────
  WALL_CREATE: 'wall:create',
  WALL_UPDATE: 'wall:update',
  WALL_DELETE: 'wall:delete',

  // ── Light events ─────────────────────────────────────────────────────
  LIGHT_CREATE: 'light:create',
  LIGHT_UPDATE: 'light:update',
  LIGHT_DELETE: 'light:delete',

  // ── Terrain events ───────────────────────────────────────────────────
  TERRAIN_CREATE: 'terrain:create',
  TERRAIN_UPDATE: 'terrain:update',
  TERRAIN_DELETE: 'terrain:delete',

  // ── Chat / Dice ──────────────────────────────────────────────────────
  CHAT_MESSAGE: 'chat:message',
  DICE_ROLL: 'dice:roll',
  /** Server → roller only: private ack with the authoritative result */
  DICE_ROLL_ACK: 'dice:roll_ack',
  /** Roller → server: animation completed, please broadcast result to room */
  DICE_RESULT: 'dice:result',
  /** Server → all: final chat broadcast after roller confirms or timeout */
  DICE_ROLL_CHAT: 'dice:roll_chat',

  // ── Cursor / presence ────────────────────────────────────────────────
  CURSOR_MOVE: 'cursor:move',
  PRESENCE_UPDATE: 'presence:update',

  // ── Campaign session events ──────────────────────────────────────────
  /** Broadcast to campaign room when active map changes. */
  MAP_CHANGE: 'map:change',
  /** Broadcast to campaign room when player list membership changes. */
  CAMPAIGN_PLAYERS_UPDATE: 'campaign:players_update',

  // ── Initiative ───────────────────────────────────────────────────────
  /** DM → server: push a new initiative order to all clients in the map room. */
  INITIATIVE_SET: 'initiative:set',
  /** Server → all clients in the map room: authoritative initiative state. */
  INITIATIVE_UPDATE: 'initiative:update',

  // ── Combat ───────────────────────────────────────────────────────────
  /** DM → server: start combat — reveals initiative tracker to all clients. */
  COMBAT_START: 'combat:start',
  /** Server → all clients in the map room: combat has started. */
  COMBAT_STARTED: 'combat:started',
  /** DM → server: end combat — hides initiative tracker and clears it. */
  COMBAT_END: 'combat:end',
  /** Server → all clients in the map room: combat has ended. */
  COMBAT_ENDED: 'combat:ended',

  // ── Token HP ─────────────────────────────────────────────────────────
  /** DM → server: set HP for one or more tokens (current + optional max). */
  TOKEN_HP_UPDATE: 'token:hp_update',
  /** Server → all clients in the map room: authoritative HP state for tokens. */
  TOKEN_HP_BROADCAST: 'token:hp_broadcast',

  // ── Ping ─────────────────────────────────────────────────────────────
  PING: 'ping',
  PONG: 'pong',
  /** Any player/DM → server: place a visible ping at a world-pixel position. */
  MAP_PING: 'map:ping',
  /** Server → all clients in the map room: show an animated ping. */
  MAP_PING_BROADCAST: 'map:ping_broadcast',

  // ── Game session lifecycle ────────────────────────────────────────────
  /** DM → server: start the game session for the campaign. */
  SESSION_START: 'session:start',
  /** Server → all campaign-room clients: session has started with chat history. */
  SESSION_STARTED: 'session:started',
  /** DM → server: end the game session for the campaign. */
  SESSION_END: 'session:end',
  /** Server → all campaign-room clients: session has ended, history cleared. */
  SESSION_ENDED: 'session:ended',

  // ── Custom content ───────────────────────────────────────────────────────
  /** Server → all campaign-room clients: custom content was imported by DM. */
  CUSTOM_CONTENT_SYNCED: 'custom_content:synced',

  // ── Shop events ──────────────────────────────────────────────────────────
  /** Server → all campaign-room clients: shop was opened by DM. */
  SHOP_OPENED: 'shop:opened',
  /** Server → all campaign-room clients: shop was closed by DM. */
  SHOP_CLOSED: 'shop:closed',
  /** Server → all campaign-room clients: shop stock/config was updated. */
  SHOP_UPDATED: 'shop:updated',
  /** Server → buyer's socket: purchase was successful. */
  SHOP_PURCHASE_SUCCESS: 'shop:purchase_success',

  // ── Rest events ───────────────────────────────────────────────────────────
  /** DM → server: trigger a long rest for all characters in the campaign. */
  LONG_REST: 'rest:long',
  /** Server → all campaign-room clients: long rest completed for all characters. */
  LONG_REST_COMPLETED: 'rest:long_completed',
  /** DM → server: trigger a short rest for all characters in the campaign. */
  SHORT_REST: 'rest:short',
  /** Server → all campaign-room clients: short rest completed for all characters. */
  SHORT_REST_COMPLETED: 'rest:short_completed',

  // ── Action economy ────────────────────────────────────────────────────────
  /** Client → server (or local-only): player uses/restores an action economy resource. */
  ACTION_USED: 'action:used',

  // ── Condition duration ────────────────────────────────────────────────────
  /** Server → all map-room clients: a timed condition has expired from a token. */
  CONDITION_EXPIRE: 'condition:expire',

  // ── Content Library events ────────────────────────────────────────────────
  /** Server → campaign room: DM has started importing content. */
  CONTENT_IMPORT_STARTED: 'content:import_started',
  /** Server → DM socket only: progress update during import. */
  CONTENT_IMPORT_PROGRESS: 'content:import_progress',
  /** Server → campaign room: import completed, content available. */
  CONTENT_IMPORT_COMPLETED: 'content:import_completed',
  /** Server → campaign room: a source book was removed from the campaign. */
  CONTENT_SOURCE_REMOVED: 'content:source_removed',
  /** Server → campaign room: DM has overridden a content entry. */
  CONTENT_OVERRIDE_UPDATED: 'content:override_updated',

  // ── Combat engine ─────────────────────────────────────────────────────
  COMBAT_ATTACK_ROLL: 'combat:attack_roll',
  COMBAT_ATTACK_RESULT: 'combat:attack_result',
  COMBAT_DAMAGE_APPLIED: 'combat:damage_applied',
  COMBAT_DEATH_SAVE_ROLL: 'combat:death_save_roll',
  COMBAT_DEATH_SAVE_RESULT: 'combat:death_save_result',
  COMBAT_CONCENTRATION_CHECK: 'combat:concentration_check',
  COMBAT_CONCENTRATION_BROKEN: 'combat:concentration_broken',
  COMBAT_CONCENTRATION_SET: 'combat:concentration_set',

  // ── Error ────────────────────────────────────────────────────────────
  ERROR: 'error',
} as const;

/** Union type of all event name values. */
export type WsEventName = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];

// ── WebSocket event payloads ───────────────────────────────────────────────

// -- Room management --------------------------------------------------------

export interface JoinCampaignPayload {
  campaignId: string;
}

export interface LeaveCampaignPayload {
  campaignId: string;
}

export interface JoinMapPayload {
  mapId: string;
}

export interface LeaveMapPayload {
  mapId: string;
}

// -- Full-state sync (server → client on join/reconnect) --------------------

export interface MapStatePayload {
  mapId: string;
  tokens: MapToken[];
  fogRegions: FogRegion[];
  walls: Wall[];
  lightSources: LightSource[];
  terrainZones: TerrainZone[];
  /** Current initiative order — empty when no combat is active. */
  initiative: InitiativeEntryPayload[];
  /** Whether combat is currently active for this map. */
  combatActive?: boolean;
  /** Grid line opacity (0–1). Broadcast so all clients use the same setting. */
  gridOpacity?: number;
  /**
   * DM-set HP overrides for tokens on this map.
   * Key = tokenId, value = { current, max }.
   * Session-only (not persisted to DB).
   */
  tokenHpMap?: Record<string, TokenHpEntry>;
}

// -- Token payloads ---------------------------------------------------------

export interface TokenCreatePayload {
  mapId: string;
  token: MapToken;
}

export interface TokenUpdatePayload {
  mapId: string;
  tokenId: string;
  changes: Partial<MapToken>;
}

export interface TokenDeletePayload {
  mapId: string;
  tokenId: string;
}

export interface TokenMovePayload {
  mapId: string;
  tokenId: string;
  x: number;
  y: number;
}

// -- Fog payloads -----------------------------------------------------------

export interface FogCreatePayload {
  mapId: string;
  fogRegion: FogRegion;
}

export interface FogUpdatePayload {
  mapId: string;
  fogRegionId: string;
  changes: Partial<FogRegion>;
}

export interface FogDeletePayload {
  mapId: string;
  fogRegionId: string;
}

// -- Wall payloads ----------------------------------------------------------

export interface WallCreatePayload {
  mapId: string;
  wall: Wall;
}

export interface WallUpdatePayload {
  mapId: string;
  wallId: string;
  changes: Partial<Wall>;
}

export interface WallDeletePayload {
  mapId: string;
  wallId: string;
}

// -- Light payloads ---------------------------------------------------------

export interface LightCreatePayload {
  mapId: string;
  lightSource: LightSource;
}

export interface LightUpdatePayload {
  mapId: string;
  lightSourceId: string;
  changes: Partial<LightSource>;
}

export interface LightDeletePayload {
  mapId: string;
  lightSourceId: string;
}

// -- Terrain payloads -------------------------------------------------------

export interface TerrainCreatePayload {
  mapId: string;
  terrainZone: TerrainZone;
}

export interface TerrainUpdatePayload {
  mapId: string;
  terrainZoneId: string;
  changes: Partial<TerrainZone>;
}

export interface TerrainDeletePayload {
  mapId: string;
  terrainZoneId: string;
}

// -- Chat / Dice payloads ---------------------------------------------------

export interface ChatMessagePayload {
  campaignId: string;
  mapId: string | null;
  type: ChatMessageType;
  content: string;
  whisperTo?: string[];
  /**
   * Client-generated correlation ID for optimistic-message reconciliation.
   * The server echoes this back in the broadcast payload so the sender can
   * identify and remove its corresponding optimistic local copy.
   */
  pendingId?: string;
}

export interface DiceRollPayload {
  campaignId: string;
  mapId: string | null;
  expression: string;
}

export interface ChatMessageBroadcast {
  message: ChatMessage;
}

export interface DiceRollBroadcast {
  message: ChatMessage;
  roll: DiceRollResult;
  /**
   * Opaque seed reserved for future deterministic throw-trajectory replay.
   * Included in the broadcast now so clients can forward-compatibly consume it
   * without a payload schema change later. Not yet consumed by clients.
   */
  animationSeed?: number;
}

/**
 * dice:roll_ack — Server → roller's socket only (NOT broadcast to room).
 * Sent after the server has rolled dice; roller plays animation then confirms.
 */
export interface DiceRollAckPayload {
  /** Server-generated message ID for later correlation with dice:result */
  messageId: string;
  /** The authoritative roll result */
  roll: DiceRollResult;
  /** The roller's username from JWT */
  rollerUsername: string;
  /** Campaign context for the pending result */
  campaignId: string;
  /** Animation seed for reproducible trajectory — reserved for future use */
  animationSeed: number;
}

/**
 * dice:result — Roller → server after animation completes.
 * Server correlates messageId to the pending roll and broadcasts chat.
 *
 * When 3D dice are enabled the roller's local physics simulation may land on
 * different face-up values than the server rolled.  The roller sends its
 * physics-derived roll so the server can override the pending result before
 * broadcasting dice:roll_chat — ensuring animation faces = banner = chat for
 * every player.
 *
 * `roll` is optional for backwards-compatibility: if absent the server falls
 * back to its own pre-rolled result (same behaviour as before this change).
 */
export interface DiceResultPayload {
  /** The messageId from the dice:roll_ack — server correlates to pending roll */
  messageId: string;
  /** Campaign context */
  campaignId: string;
  /**
   * Physics-derived roll result captured by the roller after dice-box's
   * onRollComplete fires.  When present the server substitutes this for the
   * previously stored server-side roll so all clients see the same values
   * that were visible in the 3D animation.
   */
  roll?: DiceRollResult;
}

/**
 * dice:roll_chat — Server → all clients in the campaign room.
 * Broadcast after roller confirms animation or timeout fires.
 * Identical shape to DiceRollBroadcast; keeping a named alias for clarity.
 */
export type DiceRollChatBroadcast = DiceRollBroadcast;

// -- Cursor / presence payloads ---------------------------------------------

export interface CursorMovePayload {
  mapId: string;
  position: Point;
}

export interface CursorMoveBroadcast {
  userId: string;
  username: string;
  mapId: string;
  position: Point;
}

export interface MapPingPayload {
  mapId: string;
  /** World-pixel coordinates of the ping. */
  position: Point;
  /** CSS hex colour of the pinging player's token (e.g. '#8bc34a'). Optional. */
  color?: string | null;
}

export interface MapPingBroadcast {
  /** Unique ping id (server-generated). */
  pingId: string;
  userId: string;
  username: string;
  mapId: string;
  position: Point;
  /** CSS hex colour of the pinging player's token. Null when not set. */
  color: string | null;
}

/** Represents a single connected user's presence status. */
export interface PresenceEntry {
  userId: string;
  username: string;
  /** Which map the user is currently viewing (null = campaign lobby). */
  currentMapId: string | null;
  /** ISO-8601 timestamp of last heartbeat. */
  lastSeen: string;
}

export interface PresenceUpdatePayload {
  campaignId: string;
  users: PresenceEntry[];
}

// -- Campaign session payloads ----------------------------------------------

/** Broadcast when the DM sets a new active map for the campaign. */
export interface MapChangePayload {
  campaignId: string;
  /** New active map UUID, or null if cleared. */
  mapId: string | null;
}

/** Broadcast when the campaign player list changes (join, leave, DM transfer). */
export interface CampaignPlayersUpdatePayload {
  campaignId: string;
  players: CampaignPlayer[];
}

// -- Initiative payloads ----------------------------------------------------

/** A single combatant entry in the initiative tracker. */
export interface InitiativeEntryPayload {
  /** Token ID on the map. */
  tokenId: string;
  /** Display label (token label). */
  label: string;
  /** Initiative roll result. */
  initiative: number;
  /** Whether this entry is the currently active turn. */
  isActive: boolean;
  /** Whether the token belongs to a player character. */
  isPlayer: boolean;
}

/** Client → server: DM broadcasts the current initiative state. */
export interface InitiativeSetPayload {
  mapId: string;
  entries: InitiativeEntryPayload[];
}

/** Server → all map-room clients: authoritative initiative state. */
export interface InitiativeUpdatePayload {
  mapId: string;
  entries: InitiativeEntryPayload[];
}

// -- Combat payloads --------------------------------------------------------

/** DM → server: start combat for the given map. */
export interface CombatStartPayload {
  mapId: string;
}

/** Server → all map-room clients: combat has started. */
export interface CombatStartedPayload {
  mapId: string;
}

/** DM → server: end combat for the given map. */
export interface CombatEndPayload {
  mapId: string;
}

/** Server → all map-room clients: combat has ended and initiative is cleared. */
export interface CombatEndedPayload {
  mapId: string;
}

// -- Token HP payloads ------------------------------------------------------

/** HP entry for a single token. */
export interface TokenHpEntry {
  current: number;
  max: number;
  /** Temporary HP (optional; only set for player tokens via their HUD). */
  temp?: number;
}

/**
 * DM → server: set HP for one or more tokens on the map.
 * For player tokens, only `current` may be updated (max is locked to character data).
 * For NPC/object tokens, both `current` and `max` may be set.
 */
export interface TokenHpUpdatePayload {
  mapId: string;
  /** Map of tokenId → { current, max } HP values. */
  updates: Record<string, TokenHpEntry>;
}

/** Server → all map-room clients: authoritative HP state for tokens. */
export interface TokenHpBroadcastPayload {
  mapId: string;
  /** Full token HP map for the map (replaces client-side state). */
  tokenHpMap: Record<string, TokenHpEntry>;
}

// -- Game session payloads --------------------------------------------------

/** DM → server: start the game session for a campaign. */
export interface SessionStartPayload {
  campaignId: string;
}

/** DM → server: end the game session for a campaign. */
export interface SessionEndPayload {
  campaignId: string;
}

/**
 * Server → all campaign-room clients: a game session has started.
 * Carries the full chat history so new players can see prior messages.
 */
export interface SessionStartedPayload {
  campaignId: string;
  startedAt: string; // ISO-8601
  /** Full chat history replay for the session (empty on fresh start). */
  chatHistory: ChatMessage[];
  /**
   * The campaign's current active map ID.
   * Included so late-joining clients can immediately set their activeMapId
   * without waiting for an HTTP round-trip or a map:change event.
   * `null` when no active map is set.
   */
  activeMapId: string | null;
}

/** Server → all campaign-room clients: the game session has ended and history is cleared. */
export interface SessionEndedPayload {
  campaignId: string;
}

// -- Custom content payloads -----------------------------------------------

/** Payload for CUSTOM_CONTENT_SYNCED — broadcast after DM imports content. */
export interface CustomContentSyncedPayload {
  campaignId: string;
  /** Content type that was imported. */
  type: 'spell' | 'monster' | 'item' | 'class' | 'subclass';
  /** Number of records upserted. */
  count: number;
}

// -- Shop payloads ----------------------------------------------------------

/** A single item in a shop's stock list. */
export interface ShopStockItem {
  /** UUID of the item in srd_items, or a custom name if no FK */
  itemId?: string;
  /** UUID of the campaign_content entry this item was sourced from */
  contentId?: string;
  customName?: string;
  price: number; // gold pieces
  quantity: number | null; // null = unlimited
  description?: string;
  /**
   * Full resolved data from campaign_content — only present when item
   * was added from the content library. Allows rich stat-block rendering.
   */
  contentData?: Record<string, unknown>;
  /** Content type from the library (e.g. 'item', 'base_item') */
  contentType?: string;
  /** Source book abbreviation (e.g. 'PHB', 'DMG') */
  contentSource?: string;
  /**
   * Player restriction: array of user IDs allowed to see/buy this item.
   * null or empty = all players can see and buy it.
   */
  allowedPlayerIds?: string[] | null;
  /** DM-overridden price — if set, overrides the item's default cost */
  priceOverride?: number | null;
}

/** The full shop state broadcast to clients. */
export interface ShopState {
  id: string;
  campaignId: string;
  name: string;
  isOpen: boolean;
  stock: ShopStockItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ShopOpenedPayload {
  campaignId: string;
  shop: ShopState;
}

export interface ShopClosedPayload {
  campaignId: string;
  shopId: string;
}

export interface ShopUpdatedPayload {
  campaignId: string;
  shop: ShopState;
}

export interface ShopPurchaseSuccessPayload {
  campaignId: string;
  shopId: string;
  itemName: string;
  goldSpent: number;
  buyerUserId: string;
  characterId: string;
}

// -- Rest payloads ----------------------------------------------------------

/** DM → server: trigger a long rest for all characters in the campaign. */
export interface LongRestPayload {
  campaignId: string;
}

/** Server → all campaign-room clients: long rest completed. */
export interface LongRestCompletedPayload {
  campaignId: string;
  /** Number of characters that were restored. */
  characterCount: number;
  restoredAt: string; // ISO-8601
}

/** DM → server: trigger a short rest for all characters in the campaign. */
export interface ShortRestPayload {
  campaignId: string;
}

/** Server → all campaign-room clients: short rest completed. */
export interface ShortRestCompletedPayload {
  campaignId: string;
  /** Number of characters that were restored. */
  characterCount: number;
  restoredAt: string; // ISO-8601
}

// -- Condition expire payload -----------------------------------------------

/**
 * A token condition entry with optional duration tracking.
 * Used in the session-layer (DM applies conditions to tokens with a round count).
 */
export interface TokenConditionEntry {
  /** D&D 5e condition name (e.g. "Blinded", "Poisoned"). */
  condition: string;
  /** Remaining rounds before expiry. null = indefinite. */
  remainingRounds: number | null;
}

/**
 * Server → all map-room clients: a timed condition expired from a token.
 * Emitted by the server when the DM advances turns and a condition's timer hits 0.
 */
export interface ConditionExpirePayload {
  mapId: string;
  tokenId: string;
  /** Condition name that expired. */
  condition: string;
}

// -- Action economy payloads ------------------------------------------------

/**
 * Client-local event: player uses/restores an action economy slot.
 * Tracks whether the main Action, Bonus Action, or Reaction is expended.
 * This is primarily client-local state (auto-resets on turn start) but
 * is typed here for future server-sync and DM visibility.
 */
export interface ActionUsedPayload {
  campaignId: string;
  characterId: string;
  /** Which action economy slot was toggled. */
  actionType: 'action' | 'bonus_action' | 'reaction';
  /** Whether the slot is now used (true) or restored (false). */
  used: boolean;
}

// -- Error payload ----------------------------------------------------------

export interface WsErrorPayload {
  code: string;
  message: string;
}

// -- Content Library payloads -----------------------------------------------

/** Server → campaign room: DM has started importing source books. */
export interface ContentImportStartedPayload {
  campaignId: string;
  sources: string[];
}

/** Server → DM socket only: import progress update. */
export interface ContentImportProgressPayload {
  campaignId: string;
  source: string;
  contentType: string;
  processed: number;
  total: number;
}

/** Server → campaign room: import completed. */
export interface ContentImportCompletedPayload {
  campaignId: string;
  source: string;
  counts: Record<string, number>;
}

/** Server → campaign room: a source was removed from the campaign. */
export interface ContentSourceRemovedPayload {
  campaignId: string;
  source: string;
}

/** Server → campaign room: a content override was created/updated/deleted. */
export interface ContentOverrideUpdatedPayload {
  campaignId: string;
  contentId: string;
  contentType: string;
  name: string;
}

// ── Server → Client event map (for type-safe socket handlers) ──────────────

export interface ServerToClientEvents {
  [WS_EVENTS.MAP_STATE]: (payload: MapStatePayload) => void;
  [WS_EVENTS.TOKEN_CREATE]: (payload: TokenCreatePayload) => void;
  [WS_EVENTS.TOKEN_UPDATE]: (payload: TokenUpdatePayload) => void;
  [WS_EVENTS.TOKEN_DELETE]: (payload: TokenDeletePayload) => void;
  [WS_EVENTS.TOKEN_MOVE]: (payload: TokenMovePayload) => void;
  [WS_EVENTS.FOG_CREATE]: (payload: FogCreatePayload) => void;
  [WS_EVENTS.FOG_UPDATE]: (payload: FogUpdatePayload) => void;
  [WS_EVENTS.FOG_DELETE]: (payload: FogDeletePayload) => void;
  [WS_EVENTS.WALL_CREATE]: (payload: WallCreatePayload) => void;
  [WS_EVENTS.WALL_UPDATE]: (payload: WallUpdatePayload) => void;
  [WS_EVENTS.WALL_DELETE]: (payload: WallDeletePayload) => void;
  [WS_EVENTS.LIGHT_CREATE]: (payload: LightCreatePayload) => void;
  [WS_EVENTS.LIGHT_UPDATE]: (payload: LightUpdatePayload) => void;
  [WS_EVENTS.LIGHT_DELETE]: (payload: LightDeletePayload) => void;
  [WS_EVENTS.TERRAIN_CREATE]: (payload: TerrainCreatePayload) => void;
  [WS_EVENTS.TERRAIN_UPDATE]: (payload: TerrainUpdatePayload) => void;
  [WS_EVENTS.TERRAIN_DELETE]: (payload: TerrainDeletePayload) => void;
  [WS_EVENTS.CHAT_MESSAGE]: (payload: ChatMessageBroadcast) => void;
  [WS_EVENTS.DICE_ROLL]: (payload: DiceRollBroadcast) => void;
  [WS_EVENTS.DICE_ROLL_ACK]: (payload: DiceRollAckPayload) => void;
  [WS_EVENTS.DICE_ROLL_CHAT]: (payload: DiceRollChatBroadcast) => void;
  [WS_EVENTS.CURSOR_MOVE]: (payload: CursorMoveBroadcast) => void;
  [WS_EVENTS.PRESENCE_UPDATE]: (payload: PresenceUpdatePayload) => void;
  [WS_EVENTS.MAP_CHANGE]: (payload: MapChangePayload) => void;
  [WS_EVENTS.CAMPAIGN_PLAYERS_UPDATE]: (payload: CampaignPlayersUpdatePayload) => void;
  [WS_EVENTS.INITIATIVE_UPDATE]: (payload: InitiativeUpdatePayload) => void;
  [WS_EVENTS.COMBAT_STARTED]: (payload: CombatStartedPayload) => void;
  [WS_EVENTS.COMBAT_ENDED]: (payload: CombatEndedPayload) => void;
  [WS_EVENTS.TOKEN_HP_BROADCAST]: (payload: TokenHpBroadcastPayload) => void;
  [WS_EVENTS.PONG]: () => void;
  [WS_EVENTS.MAP_PING_BROADCAST]: (payload: MapPingBroadcast) => void;
  [WS_EVENTS.SESSION_STARTED]: (payload: SessionStartedPayload) => void;
  [WS_EVENTS.SESSION_ENDED]: (payload: SessionEndedPayload) => void;
  [WS_EVENTS.LONG_REST_COMPLETED]: (payload: LongRestCompletedPayload) => void;
  [WS_EVENTS.SHORT_REST_COMPLETED]: (payload: ShortRestCompletedPayload) => void;
  [WS_EVENTS.CONDITION_EXPIRE]: (payload: ConditionExpirePayload) => void;
  [WS_EVENTS.CUSTOM_CONTENT_SYNCED]: (payload: CustomContentSyncedPayload) => void;
  [WS_EVENTS.CONTENT_IMPORT_STARTED]: (payload: ContentImportStartedPayload) => void;
  [WS_EVENTS.CONTENT_IMPORT_PROGRESS]: (payload: ContentImportProgressPayload) => void;
  [WS_EVENTS.CONTENT_IMPORT_COMPLETED]: (payload: ContentImportCompletedPayload) => void;
  [WS_EVENTS.CONTENT_SOURCE_REMOVED]: (payload: ContentSourceRemovedPayload) => void;
  [WS_EVENTS.CONTENT_OVERRIDE_UPDATED]: (payload: ContentOverrideUpdatedPayload) => void;
  [WS_EVENTS.SHOP_OPENED]: (payload: ShopOpenedPayload) => void;
  [WS_EVENTS.SHOP_CLOSED]: (payload: ShopClosedPayload) => void;
  [WS_EVENTS.SHOP_UPDATED]: (payload: ShopUpdatedPayload) => void;
  [WS_EVENTS.SHOP_PURCHASE_SUCCESS]: (payload: ShopPurchaseSuccessPayload) => void;
  // Combat engine
  [WS_EVENTS.COMBAT_ATTACK_RESULT]: (payload: import('./combat.js').AttackResult) => void;
  [WS_EVENTS.COMBAT_DAMAGE_APPLIED]: (payload: import('./combat.js').DamageApplication) => void;
  [WS_EVENTS.COMBAT_DEATH_SAVE_RESULT]: (payload: import('./combat.js').DeathSaveResult) => void;
  [WS_EVENTS.COMBAT_CONCENTRATION_CHECK]: (payload: import('./combat.js').ConcentrationCheck) => void;
  [WS_EVENTS.COMBAT_CONCENTRATION_BROKEN]: (payload: { casterId: string; spellName: string }) => void;
  [WS_EVENTS.ERROR]: (payload: WsErrorPayload) => void;
}

// ── Client → Server event map ──────────────────────────────────────────────

export interface ClientToServerEvents {
  [WS_EVENTS.JOIN_CAMPAIGN]: (payload: JoinCampaignPayload) => void;
  [WS_EVENTS.LEAVE_CAMPAIGN]: (payload: LeaveCampaignPayload) => void;
  [WS_EVENTS.JOIN_MAP]: (payload: JoinMapPayload) => void;
  [WS_EVENTS.LEAVE_MAP]: (payload: LeaveMapPayload) => void;
  [WS_EVENTS.TOKEN_CREATE]: (payload: TokenCreatePayload) => void;
  [WS_EVENTS.TOKEN_UPDATE]: (payload: TokenUpdatePayload) => void;
  [WS_EVENTS.TOKEN_DELETE]: (payload: TokenDeletePayload) => void;
  [WS_EVENTS.TOKEN_MOVE]: (payload: TokenMovePayload) => void;
  [WS_EVENTS.FOG_CREATE]: (payload: FogCreatePayload) => void;
  [WS_EVENTS.FOG_UPDATE]: (payload: FogUpdatePayload) => void;
  [WS_EVENTS.FOG_DELETE]: (payload: FogDeletePayload) => void;
  [WS_EVENTS.WALL_CREATE]: (payload: WallCreatePayload) => void;
  [WS_EVENTS.WALL_UPDATE]: (payload: WallUpdatePayload) => void;
  [WS_EVENTS.WALL_DELETE]: (payload: WallDeletePayload) => void;
  [WS_EVENTS.LIGHT_CREATE]: (payload: LightCreatePayload) => void;
  [WS_EVENTS.LIGHT_UPDATE]: (payload: LightUpdatePayload) => void;
  [WS_EVENTS.LIGHT_DELETE]: (payload: LightDeletePayload) => void;
  [WS_EVENTS.TERRAIN_CREATE]: (payload: TerrainCreatePayload) => void;
  [WS_EVENTS.TERRAIN_UPDATE]: (payload: TerrainUpdatePayload) => void;
  [WS_EVENTS.TERRAIN_DELETE]: (payload: TerrainDeletePayload) => void;
  [WS_EVENTS.CHAT_MESSAGE]: (payload: ChatMessagePayload) => void;
  [WS_EVENTS.DICE_ROLL]: (payload: DiceRollPayload) => void;
  [WS_EVENTS.DICE_RESULT]: (payload: DiceResultPayload) => void;
  [WS_EVENTS.CURSOR_MOVE]: (payload: CursorMovePayload) => void;
  /**
   * DM sends this to set the active map for the campaign session.
   * Server persists the change and broadcasts MAP_CHANGE to the campaign room.
   */
  [WS_EVENTS.MAP_CHANGE]: (payload: MapChangePayload) => void;
  [WS_EVENTS.INITIATIVE_SET]: (payload: InitiativeSetPayload) => void;
  [WS_EVENTS.COMBAT_START]: (payload: CombatStartPayload) => void;
  [WS_EVENTS.COMBAT_END]: (payload: CombatEndPayload) => void;
  [WS_EVENTS.TOKEN_HP_UPDATE]: (payload: TokenHpUpdatePayload) => void;
  [WS_EVENTS.PING]: () => void;
  [WS_EVENTS.MAP_PING]: (payload: MapPingPayload) => void;
  /** DM → server: start the game session. */
  [WS_EVENTS.SESSION_START]: (payload: SessionStartPayload) => void;
  /** DM → server: end the game session. */
  [WS_EVENTS.SESSION_END]: (payload: SessionEndPayload) => void;
  /** DM → server: trigger a long rest for all characters. */
  [WS_EVENTS.LONG_REST]: (payload: LongRestPayload) => void;
  /** DM → server: trigger a short rest for all characters. */
  [WS_EVENTS.SHORT_REST]: (payload: ShortRestPayload) => void;
  /** Client → server: player uses/restores an action economy slot. */
  [WS_EVENTS.ACTION_USED]: (payload: ActionUsedPayload) => void;
  // Combat engine
  [WS_EVENTS.COMBAT_ATTACK_ROLL]: (payload: import('./combat.js').AttackRoll) => void;
  [WS_EVENTS.COMBAT_DEATH_SAVE_ROLL]: (payload: import('./combat.js').DeathSaveRoll) => void;
  [WS_EVENTS.COMBAT_CONCENTRATION_SET]: (payload: import('./combat.js').ConcentrationState) => void;
}
