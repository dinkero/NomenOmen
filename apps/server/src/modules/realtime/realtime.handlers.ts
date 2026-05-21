// ---------------------------------------------------------------------------
// Socket.io event handlers — Milestone 4
// ---------------------------------------------------------------------------

import { eq, and } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';

import {
  getDb,
  campaigns,
  campaignPlayers,
  users,
  characters,
  maps,
  mapTokens,
  mapFogRegions,
  mapWalls,
  lightSources,
  terrainZones,
} from '../../db/index.js';

import {
  joinCampaignPayloadSchema,
  leaveCampaignPayloadSchema,
  joinMapPayloadSchema,
  leaveMapPayloadSchema,
  tokenMovePayloadSchema,
  tokenCreatePayloadSchema,
  tokenUpdatePayloadSchema,
  tokenDeletePayloadSchema,
  fogCreatePayloadSchema,
  fogUpdatePayloadSchema,
  fogDeletePayloadSchema,
  wallCreatePayloadSchema,
  wallUpdatePayloadSchema,
  wallDeletePayloadSchema,
  lightCreatePayloadSchema,
  lightUpdatePayloadSchema,
  lightDeletePayloadSchema,
  terrainCreatePayloadSchema,
  terrainUpdatePayloadSchema,
  terrainDeletePayloadSchema,
  chatMessagePayloadSchema,
  diceRollPayloadSchema,
  diceResultPayloadSchema,
  cursorMovePayloadSchema,
  mapPingPayloadSchema,
  mapChangePayloadSchema,
  initiativeSetPayloadSchema,
  combatStartPayloadSchema,
  combatEndPayloadSchema,
  tokenHpUpdatePayloadSchema,
  sessionStartPayloadSchema,
  sessionEndPayloadSchema,
  longRestPayloadSchema,
  shortRestPayloadSchema,
  combatAttackRollPayloadSchema,
  combatDeathSaveRollPayloadSchema,
  combatConcentrationSetPayloadSchema,
} from '@nomenomen/shared';

import type {
  MapStatePayload,
  MapToken,
  TokenAura,
  FogRegion,
  Wall,
  LightSource,
  TerrainZone,
  ChatMessage,
  DiceRollResult,
  GridType,
  TokenType,
  FogShape,
  WallType,
  DoorState,
  LightType,
  TerrainShape,
  TerrainDifficulty,
  Point,
  CampaignRole,
  WS_EVENTS,
  InitiativeEntryPayload,
  TokenHpEntry,
  AttackResult,
  DamageApplication,
  DeathSaveState,
  DeathSaveResult,
  ConcentrationState,
} from '@nomenomen/shared';

import { WS_EVENTS as EV } from '@nomenomen/shared';
import {
  resolveDeathSave,
  initialDeathSaveState,
  getModifiersFromConditions,
  resolveAdvantageState,
  concentrationDC,
} from '@nomenomen/shared';

import type { NomenOmenIO, NomenOmenSocket } from './realtime.types.js';
import { campaignRoom, mapRoom } from './realtime.types.js';
import {
  SocketAuthError,
  assertCampaignMember,
  assertMapMember,
  assertMapDm,
  assertCampaignDm,
} from './realtime.auth.js';
import { upsertPresence, removePresence, getCampaignPresence, setUserMap } from './presence.js';
import { rollDice } from './dice.js';
import {
  longRestAllCharacters,
  shortRestAllCharacters,
} from '../characters/characters-depth.service.js';
import {
  isSessionActive,
  startSession,
  endSession,
  getSession,
  appendChatMessage,
  getChatHistory,
  onLobbyJoin,
  onLobbyEmpty,
  setOnAutoEnd,
} from './session.js';

// ── Pending dice rolls (two-phase protocol) ────────────────────────────────
//
// When a player rolls dice, we store the authoritative result here while the
// roller's client plays its 3D animation.  Once the roller confirms via
// dice:result, we flush to dice:roll_chat for the entire campaign room.
// A safety timeout auto-flushes after 15 seconds so the game is never stuck.

/** Safety timeout before auto-broadcasting a pending dice roll (ms). */
const DICE_RESULT_TIMEOUT_MS = 15_000;

interface PendingRoll {
  message: ChatMessage;
  roll: DiceRollResult;
  campaignId: string;
  timer: ReturnType<typeof setTimeout>;
}

/** Module-scoped map: messageId → pending roll awaiting roller confirmation. */
const pendingRolls = new Map<string, PendingRoll>();

// ── Initiative state (in-memory, per map) ─────────────────────────────────
//
// Persisted only for the lifetime of the server process.  On initiative:set
// we store the order here so that clients who join or refresh mid-session
// receive the current initiative in their map:state response.

/** Module-scoped map: mapId → current initiative order. */
const mapInitiative = new Map<string, InitiativeEntryPayload[]>();

/** Module-scoped map: mapId → whether combat is currently active. */
const mapCombatActive = new Map<string, boolean>();

/**
 * Module-scoped map: mapId → { tokenId → { current, max } }.
 * Stores DM-set HP overrides for tokens on a map.
 * Session-only (not persisted to DB).
 */
const mapTokenHp = new Map<string, Record<string, TokenHpEntry>>();

/** Module-scoped map: mapId → { characterId → DeathSaveState }. Session-only. */
const mapDeathSaves = new Map<string, Record<string, DeathSaveState>>();

/** Module-scoped map: mapId → { casterId → ConcentrationState }. Session-only. */
const mapConcentration = new Map<string, Record<string, ConcentrationState>>();

// ── DTO conversion helpers (mirrors maps.service.ts) ──────────────────────

function toTokenDto(row: typeof mapTokens.$inferSelect): MapToken {
  return {
    id: row.id,
    mapId: row.mapId,
    characterId: row.characterId,
    tokenType: row.tokenType as TokenType,
    label: row.label,
    imageUrl: row.imageUrl,
    color: row.color ?? null,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    rotation: row.rotation,
    visible: row.visible,
    zIndex: row.zIndex,
    conditions: (row.conditions ?? []) as string[],
    visionRange: row.visionRange ?? 30,
    auras: (row.auras ?? []) as TokenAura[],
    bestiaryId: row.bestiaryId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFogDto(row: typeof mapFogRegions.$inferSelect): FogRegion {
  return {
    id: row.id,
    mapId: row.mapId,
    shape: row.shape as FogShape,
    points: (row.points ?? []) as Point[],
    revealed: row.revealed,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toWallDto(row: typeof mapWalls.$inferSelect): Wall {
  return {
    id: row.id,
    mapId: row.mapId,
    wallType: row.wallType as WallType,
    doorState: row.doorState as DoorState | null,
    start: { x: row.startX, y: row.startY },
    end: { x: row.endX, y: row.endY },
    blocksVision: row.blocksVision,
    blocksMovement: row.blocksMovement,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLightDto(row: typeof lightSources.$inferSelect): LightSource {
  return {
    id: row.id,
    mapId: row.mapId,
    tokenId: row.tokenId,
    lightType: row.lightType as LightType,
    position: { x: row.positionX, y: row.positionY },
    brightRadius: row.brightRadius,
    dimRadius: row.dimRadius,
    color: row.color,
    intensity: row.intensity,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTerrainDto(row: typeof terrainZones.$inferSelect): TerrainZone {
  return {
    id: row.id,
    mapId: row.mapId,
    shape: row.shape as TerrainShape,
    points: (row.points ?? []) as Point[],
    difficulty: row.difficulty as TerrainDifficulty,
    label: row.label,
    color: row.color,
    opacity: row.opacity,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ── Debug helper ────────────────────────────────────────────────────────────

function debugRT(stage: string, details: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'production') return;
  console.debug(`[realtime] ${stage}`, details);
}

// ── Error helper ────────────────────────────────────────────────────────────

function emitError(socket: NomenOmenSocket, code: string, message: string): void {
  socket.emit(EV.ERROR, { code, message });
}

/**
 * Wrap an async handler so socket errors are caught and emitted back
 * to the requesting socket rather than crashing the server.
 */
function guard(socket: NomenOmenSocket, fn: () => Promise<void>): void {
  fn().catch((err: unknown) => {
    if (err instanceof SocketAuthError) {
      // Log auth errors server-side so they appear in terminal output — previously
      // these were silently forwarded to the client with no server trace, making
      // socket failures (especially chat) invisible in captured logs.
      console.error('[realtime] guard SocketAuthError', {
        code: err.code,
        message: err.message,
        userId: socket.data.userId,
        socketId: socket.id,
      });
      emitError(socket, err.code, err.message);
    } else {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred';
      // Log unexpected errors (incl. Zod parse failures) server-side.
      console.error('[realtime] guard error', {
        error: msg,
        stack: err instanceof Error ? err.stack : undefined,
        userId: socket.data.userId,
        socketId: socket.id,
      });
      emitError(socket, 'INTERNAL_ERROR', msg);
      socket.data.userId &&
        socket.to(socket.id).emit(EV.ERROR, { code: 'INTERNAL_ERROR', message: msg });
    }
  });
}

// ── Campaign player list helpers ────────────────────────────────────────────

/**
 * Fetch all campaign players with user info (including character name) and
 * broadcast CAMPAIGN_PLAYERS_UPDATE to the campaign room.
 *
 * Phase-4: added left-join on characters table so characterName is included
 * in the socket payload, matching the HTTP campaign detail response shape.
 */
async function broadcastCampaignPlayers(io: NomenOmenIO, campaignId: string): Promise<void> {
  const db = getDb();

  const playerRows = await db
    .select({
      campaignId: campaignPlayers.campaignId,
      userId: campaignPlayers.userId,
      characterId: campaignPlayers.characterId,
      role: campaignPlayers.role,
      joinedAt: campaignPlayers.joinedAt,
      username: users.username,
      characterName: characters.name,
      portraitUrl: characters.portraitUrl,
    })
    .from(campaignPlayers)
    .innerJoin(users, eq(campaignPlayers.userId, users.id))
    .leftJoin(characters, eq(campaignPlayers.characterId, characters.id))
    .where(eq(campaignPlayers.campaignId, campaignId));

  const players = playerRows.map((p) => ({
    campaignId: p.campaignId,
    userId: p.userId,
    characterId: p.characterId,
    role: p.role as CampaignRole,
    joinedAt: p.joinedAt.toISOString(),
    username: p.username,
    characterName: p.characterName ?? null,
    portraitUrl: p.portraitUrl ?? null,
  }));

  debugRT('BROADCAST campaign:players_update', {
    campaignId,
    playerCount: players.length,
    room: campaignRoom(campaignId),
  });
  io.to(campaignRoom(campaignId)).emit(EV.CAMPAIGN_PLAYERS_UPDATE, {
    campaignId,
    players,
  });
}

// ── Full map state fetch ────────────────────────────────────────────────────

/**
 * Fetch the complete map state from the DB and return it.
 * Non-DM players receive only visible tokens.
 */
async function fetchMapState(mapId: string, isDm: boolean): Promise<MapStatePayload> {
  const db = getDb();

  const [mapRow, allTokens, allFog, allWalls, allLights, allTerrain] = await Promise.all([
    db.query.maps.findFirst({ where: eq(maps.id, mapId) }),
    db.select().from(mapTokens).where(eq(mapTokens.mapId, mapId)),
    db.select().from(mapFogRegions).where(eq(mapFogRegions.mapId, mapId)),
    db.select().from(mapWalls).where(eq(mapWalls.mapId, mapId)),
    db.select().from(lightSources).where(eq(lightSources.mapId, mapId)),
    db.select().from(terrainZones).where(eq(terrainZones.mapId, mapId)),
  ]);

  const visibleTokens = isDm ? allTokens : allTokens.filter((t) => t.visible);

  return {
    mapId,
    tokens: visibleTokens.map(toTokenDto),
    fogRegions: allFog.map(toFogDto),
    walls: allWalls.map(toWallDto),
    lightSources: allLights.map(toLightDto),
    terrainZones: allTerrain.map(toTerrainDto),
    initiative: mapInitiative.get(mapId) ?? [],
    combatActive: mapCombatActive.get(mapId) ?? false,
    gridOpacity: mapRow?.gridOpacity ?? 0.45,
    tokenHpMap: mapTokenHp.get(mapId) ?? {},
  };
}

// ── Session auto-end callback ─────────────────────────────────────────────
//
// Registered once at module load; called by the session manager when a campaign
// room has been empty for INACTIVITY_TIMEOUT_MS.  We need a reference to `io`
// to broadcast SESSION_ENDED, but that isn't available at module scope.
// The pattern: store `io` in a module-level variable the first time
// registerSocketHandlers is called, then pass it into setOnAutoEnd.

let _io: NomenOmenIO | null = null;

// ══════════════════════════════════════════════════════════════════════════════
// Main handler registration
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Register all event handlers for a newly connected socket.
 */
export function registerSocketHandlers(io: NomenOmenIO, socket: NomenOmenSocket): void {
  // Capture the io reference once (used for auto-end broadcast)
  if (!_io) {
    _io = io;
    setOnAutoEnd((campaignId) => {
      debugRT('AUTO-END session (inactivity)', { campaignId });
      io.to(campaignRoom(campaignId)).emit(EV.SESSION_ENDED, { campaignId });
    });
  }
  const userId = socket.data.userId;
  const username = socket.data.username;

  // ── campaign:join ──────────────────────────────────────────────────────────
  socket.on(EV.JOIN_CAMPAIGN, (payload) => {
    guard(socket, async () => {
      const data = joinCampaignPayloadSchema.parse(payload);

      // Verify membership
      await assertCampaignMember(userId, data.campaignId);

      // Join the campaign room
      await socket.join(campaignRoom(data.campaignId));

      debugRT('campaign:join', {
        campaignId: data.campaignId,
        userId,
        username,
        socketId: socket.id,
      });

      // Track presence
      upsertPresence(userId, username, data.campaignId, null);

      // Cancel any pending inactivity timer (player joined the lobby)
      onLobbyJoin(data.campaignId);

      // If a session is active, send its state + chat history to the joining
      // socket so new players can read the conversation from the beginning.
      // We also include the campaign's activeMapId so the client can
      // immediately set it without waiting for an HTTP round-trip.
      if (isSessionActive(data.campaignId)) {
        const history = getChatHistory(data.campaignId);
        const sess = getSession(data.campaignId);

        // Look up the current activeMapId from the database so the joining
        // client knows which map is active right away.
        const db = getDb();
        const campaign = await db.query.campaigns.findFirst({
          where: eq(campaigns.id, data.campaignId),
          columns: { activeMapId: true },
        });

        socket.emit(EV.SESSION_STARTED, {
          campaignId: data.campaignId,
          startedAt: sess?.startedAt.toISOString() ?? new Date().toISOString(),
          chatHistory: history,
          activeMapId: campaign?.activeMapId ?? null,
        });
      }

      // Broadcast updated presence to the campaign room
      const presence = getCampaignPresence(data.campaignId);
      io.to(campaignRoom(data.campaignId)).emit(EV.PRESENCE_UPDATE, {
        campaignId: data.campaignId,
        users: presence,
      });

      // Broadcast updated player list so clients can refresh without reload
      await broadcastCampaignPlayers(io, data.campaignId);
    });
  });

  // ── campaign:leave ─────────────────────────────────────────────────────────
  socket.on(EV.LEAVE_CAMPAIGN, (payload) => {
    guard(socket, async () => {
      const data = leaveCampaignPayloadSchema.parse(payload);

      await socket.leave(campaignRoom(data.campaignId));
      removePresence(userId);

      const presence = getCampaignPresence(data.campaignId);
      io.to(campaignRoom(data.campaignId)).emit(EV.PRESENCE_UPDATE, {
        campaignId: data.campaignId,
        users: presence,
      });

      // If the campaign room is now empty, arm the inactivity timer
      const roomSockets = await io.in(campaignRoom(data.campaignId)).fetchSockets();
      if (roomSockets.length === 0) {
        onLobbyEmpty(data.campaignId);
      }

      // Broadcast updated player list
      await broadcastCampaignPlayers(io, data.campaignId);
    });
  });

  // ── map:join ───────────────────────────────────────────────────────────────
  socket.on(EV.JOIN_MAP, (payload) => {
    guard(socket, async () => {
      const data = joinMapPayloadSchema.parse(payload);
      debugRT('RECV map:join', { mapId: data.mapId, userId, username, socketId: socket.id });

      const { campaignId, isDm } = await assertMapMember(userId, data.mapId);

      // Join map room (also ensure campaign room is joined)
      await socket.join(mapRoom(data.mapId));
      await socket.join(campaignRoom(campaignId));

      // Update presence
      upsertPresence(userId, username, campaignId, data.mapId);
      setUserMap(userId, data.mapId);

      // Send full map state to this socket
      const state = await fetchMapState(data.mapId, isDm);
      debugRT('SEND map:state', {
        mapId: data.mapId,
        tokenCount: state.tokens.length,
        isDm,
        socketId: socket.id,
      });
      socket.emit(EV.MAP_STATE, state);

      // Broadcast updated presence to campaign room
      const presence = getCampaignPresence(campaignId);
      io.to(campaignRoom(campaignId)).emit(EV.PRESENCE_UPDATE, {
        campaignId,
        users: presence,
      });
    });
  });

  // ── map:leave ──────────────────────────────────────────────────────────────
  socket.on(EV.LEAVE_MAP, (payload) => {
    guard(socket, async () => {
      const data = leaveMapPayloadSchema.parse(payload);

      await socket.leave(mapRoom(data.mapId));
      setUserMap(userId, null);

      // Find which campaign this map belongs to for presence broadcast
      const db = getDb();
      const map = await db.query.maps.findFirst({
        where: eq(maps.id, data.mapId),
      });

      if (map) {
        upsertPresence(userId, username, map.campaignId, null);
        const presence = getCampaignPresence(map.campaignId);
        io.to(campaignRoom(map.campaignId)).emit(EV.PRESENCE_UPDATE, {
          campaignId: map.campaignId,
          users: presence,
        });
      }
    });
  });

  // ── token:move ─────────────────────────────────────────────────────────────
  socket.on(EV.TOKEN_MOVE, (payload) => {
    guard(socket, async () => {
      const data = tokenMovePayloadSchema.parse(payload);
      debugRT('RECV token:move', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        x: data.x,
        y: data.y,
        userId,
        socketId: socket.id,
      });

      const { isDm } = await assertMapMember(userId, data.mapId);

      const db = getDb();
      const token = await db.query.mapTokens.findFirst({
        where: and(eq(mapTokens.id, data.tokenId), eq(mapTokens.mapId, data.mapId)),
      });

      if (!token) {
        throw new SocketAuthError('TOKEN_NOT_FOUND', 'Token not found');
      }

      // Players can only move tokens linked to their own character
      if (!isDm && token.characterId) {
        // Allow movement of own-character tokens; block NPC/unlinked tokens
        const player = await getDb().query.campaignPlayers.findFirst({
          where: (cp) => and(eq(cp.userId, userId), eq(cp.characterId, token.characterId!)),
        });

        if (!player) {
          throw new SocketAuthError(
            'NOT_TOKEN_OWNER',
            'You can only move your own character token',
          );
        }
      } else if (!isDm && !token.characterId) {
        throw new SocketAuthError('NOT_DM', 'Only the DM can move NPC tokens');
      }

      // Persist the move
      await db
        .update(mapTokens)
        .set({ x: data.x, y: data.y, updatedAt: new Date() })
        .where(eq(mapTokens.id, data.tokenId));

      // Broadcast to all in the map room
      const moveRecipients = await io.in(mapRoom(data.mapId)).fetchSockets();
      debugRT('BROADCAST token:move', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        recipientCount: moveRecipients.length,
        recipientSocketIds: moveRecipients.map((s) => s.id),
      });
      io.to(mapRoom(data.mapId)).emit(EV.TOKEN_MOVE, {
        mapId: data.mapId,
        tokenId: data.tokenId,
        x: data.x,
        y: data.y,
      });
    });
  });

  // ── token:create ───────────────────────────────────────────────────────────
  socket.on(EV.TOKEN_CREATE, (payload) => {
    guard(socket, async () => {
      const data = tokenCreatePayloadSchema.parse(payload);
      debugRT('RECV token:create', {
        mapId: data.mapId,
        label: data.token.label,
        userId,
        socketId: socket.id,
      });

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [inserted] = await db
        .insert(mapTokens)
        .values({
          id: data.token.id ?? uuidv4(),
          mapId: data.mapId,
          characterId: data.token.characterId ?? null,
          tokenType: data.token.tokenType ?? 'npc',
          label: data.token.label,
          imageUrl: data.token.imageUrl ?? null,
          x: data.token.x,
          y: data.token.y,
          width: data.token.width ?? 1,
          height: data.token.height ?? 1,
          rotation: data.token.rotation ?? 0,
          visible: data.token.visible ?? true,
          zIndex: data.token.zIndex ?? 0,
          conditions: data.token.conditions ?? [],
          bestiaryId: data.token.bestiaryId ?? null,
        })
        .returning();

      if (!inserted) throw new Error('Failed to create token');

      const createRecipients = await io.in(mapRoom(data.mapId)).fetchSockets();
      debugRT('BROADCAST token:create', {
        tokenId: inserted.id,
        mapId: data.mapId,
        recipientCount: createRecipients.length,
        recipientSocketIds: createRecipients.map((s) => s.id),
      });
      io.to(mapRoom(data.mapId)).emit(EV.TOKEN_CREATE, {
        mapId: data.mapId,
        token: toTokenDto(inserted),
      });
    });
  });

  // ── token:update ───────────────────────────────────────────────────────────
  socket.on(EV.TOKEN_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = tokenUpdatePayloadSchema.parse(payload);
      debugRT('RECV token:update', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        changedKeys: Object.keys(data.changes),
        userId,
        socketId: socket.id,
      });

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [updated] = await db
        .update(mapTokens)
        .set({
          ...(data.changes.label !== undefined && { label: data.changes.label }),
          ...(data.changes.imageUrl !== undefined && { imageUrl: data.changes.imageUrl }),
          ...(data.changes.x !== undefined && { x: data.changes.x }),
          ...(data.changes.y !== undefined && { y: data.changes.y }),
          ...(data.changes.width !== undefined && { width: data.changes.width }),
          ...(data.changes.height !== undefined && { height: data.changes.height }),
          ...(data.changes.rotation !== undefined && { rotation: data.changes.rotation }),
          ...(data.changes.visible !== undefined && { visible: data.changes.visible }),
          ...(data.changes.zIndex !== undefined && { zIndex: data.changes.zIndex }),
          ...(data.changes.conditions !== undefined && { conditions: data.changes.conditions }),
          ...(data.changes.visionRange !== undefined && { visionRange: data.changes.visionRange }),
          ...(data.changes.auras !== undefined && { auras: data.changes.auras }),
          updatedAt: new Date(),
        })
        .where(and(eq(mapTokens.id, data.tokenId), eq(mapTokens.mapId, data.mapId)))
        .returning();

      if (!updated) throw new SocketAuthError('TOKEN_NOT_FOUND', 'Token not found');

      const updateRecipients = await io.in(mapRoom(data.mapId)).fetchSockets();
      debugRT('BROADCAST token:update', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        recipientCount: updateRecipients.length,
        recipientSocketIds: updateRecipients.map((s) => s.id),
      });
      io.to(mapRoom(data.mapId)).emit(EV.TOKEN_UPDATE, {
        mapId: data.mapId,
        tokenId: data.tokenId,
        changes: toTokenDto(updated),
      });
    });
  });

  // ── token:delete ───────────────────────────────────────────────────────────
  socket.on(EV.TOKEN_DELETE, (payload) => {
    guard(socket, async () => {
      const data = tokenDeletePayloadSchema.parse(payload);
      debugRT('RECV token:delete', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        userId,
        socketId: socket.id,
      });

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      await db
        .delete(mapTokens)
        .where(and(eq(mapTokens.id, data.tokenId), eq(mapTokens.mapId, data.mapId)));

      const deleteRecipients = await io.in(mapRoom(data.mapId)).fetchSockets();
      debugRT('BROADCAST token:delete', {
        tokenId: data.tokenId,
        mapId: data.mapId,
        recipientCount: deleteRecipients.length,
        recipientSocketIds: deleteRecipients.map((s) => s.id),
      });
      io.to(mapRoom(data.mapId)).emit(EV.TOKEN_DELETE, {
        mapId: data.mapId,
        tokenId: data.tokenId,
      });
    });
  });

  // ── fog:create ─────────────────────────────────────────────────────────────
  socket.on(EV.FOG_CREATE, (payload) => {
    guard(socket, async () => {
      const data = fogCreatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [inserted] = await db
        .insert(mapFogRegions)
        .values({
          id: data.fogRegion.id ?? uuidv4(),
          mapId: data.mapId,
          shape: data.fogRegion.shape,
          points: data.fogRegion.points,
          revealed: data.fogRegion.revealed ?? false,
        })
        .returning();

      if (!inserted) throw new Error('Failed to create fog region');

      io.to(mapRoom(data.mapId)).emit(EV.FOG_CREATE, {
        mapId: data.mapId,
        fogRegion: toFogDto(inserted),
      });
    });
  });

  // ── fog:update ─────────────────────────────────────────────────────────────
  socket.on(EV.FOG_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = fogUpdatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [updated] = await db
        .update(mapFogRegions)
        .set({
          ...(data.changes.shape !== undefined && { shape: data.changes.shape }),
          ...(data.changes.points !== undefined && { points: data.changes.points }),
          ...(data.changes.revealed !== undefined && { revealed: data.changes.revealed }),
          updatedAt: new Date(),
        })
        .where(and(eq(mapFogRegions.id, data.fogRegionId), eq(mapFogRegions.mapId, data.mapId)))
        .returning();

      if (!updated) throw new SocketAuthError('FOG_NOT_FOUND', 'Fog region not found');

      io.to(mapRoom(data.mapId)).emit(EV.FOG_UPDATE, {
        mapId: data.mapId,
        fogRegionId: data.fogRegionId,
        changes: toFogDto(updated),
      });
    });
  });

  // ── fog:delete ─────────────────────────────────────────────────────────────
  socket.on(EV.FOG_DELETE, (payload) => {
    guard(socket, async () => {
      const data = fogDeletePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      await db
        .delete(mapFogRegions)
        .where(and(eq(mapFogRegions.id, data.fogRegionId), eq(mapFogRegions.mapId, data.mapId)));

      io.to(mapRoom(data.mapId)).emit(EV.FOG_DELETE, {
        mapId: data.mapId,
        fogRegionId: data.fogRegionId,
      });
    });
  });

  // ── wall:create ────────────────────────────────────────────────────────────
  socket.on(EV.WALL_CREATE, (payload) => {
    guard(socket, async () => {
      const data = wallCreatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [inserted] = await db
        .insert(mapWalls)
        .values({
          id: data.wall.id ?? uuidv4(),
          mapId: data.mapId,
          wallType: data.wall.wallType,
          doorState: data.wall.doorState ?? null,
          startX: data.wall.start.x,
          startY: data.wall.start.y,
          endX: data.wall.end.x,
          endY: data.wall.end.y,
          blocksVision: data.wall.blocksVision ?? true,
          blocksMovement: data.wall.blocksMovement ?? true,
        })
        .returning();

      if (!inserted) throw new Error('Failed to create wall');

      io.to(mapRoom(data.mapId)).emit(EV.WALL_CREATE, {
        mapId: data.mapId,
        wall: toWallDto(inserted),
      });
    });
  });

  // ── wall:update ────────────────────────────────────────────────────────────
  socket.on(EV.WALL_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = wallUpdatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [updated] = await db
        .update(mapWalls)
        .set({
          ...(data.changes.wallType !== undefined && { wallType: data.changes.wallType }),
          ...(data.changes.doorState !== undefined && { doorState: data.changes.doorState }),
          ...(data.changes.start !== undefined && {
            startX: data.changes.start.x,
            startY: data.changes.start.y,
          }),
          ...(data.changes.end !== undefined && {
            endX: data.changes.end.x,
            endY: data.changes.end.y,
          }),
          ...(data.changes.blocksVision !== undefined && {
            blocksVision: data.changes.blocksVision,
          }),
          ...(data.changes.blocksMovement !== undefined && {
            blocksMovement: data.changes.blocksMovement,
          }),
          updatedAt: new Date(),
        })
        .where(and(eq(mapWalls.id, data.wallId), eq(mapWalls.mapId, data.mapId)))
        .returning();

      if (!updated) throw new SocketAuthError('WALL_NOT_FOUND', 'Wall not found');

      io.to(mapRoom(data.mapId)).emit(EV.WALL_UPDATE, {
        mapId: data.mapId,
        wallId: data.wallId,
        changes: toWallDto(updated),
      });
    });
  });

  // ── wall:delete ────────────────────────────────────────────────────────────
  socket.on(EV.WALL_DELETE, (payload) => {
    guard(socket, async () => {
      const data = wallDeletePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      await db
        .delete(mapWalls)
        .where(and(eq(mapWalls.id, data.wallId), eq(mapWalls.mapId, data.mapId)));

      io.to(mapRoom(data.mapId)).emit(EV.WALL_DELETE, {
        mapId: data.mapId,
        wallId: data.wallId,
      });
    });
  });

  // ── light:create ───────────────────────────────────────────────────────────
  socket.on(EV.LIGHT_CREATE, (payload) => {
    guard(socket, async () => {
      const data = lightCreatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [inserted] = await db
        .insert(lightSources)
        .values({
          id: data.lightSource.id ?? uuidv4(),
          mapId: data.mapId,
          tokenId: data.lightSource.tokenId ?? null,
          lightType: data.lightSource.lightType,
          positionX: data.lightSource.position.x,
          positionY: data.lightSource.position.y,
          brightRadius: data.lightSource.brightRadius,
          dimRadius: data.lightSource.dimRadius,
          color: data.lightSource.color ?? '#ffffff',
          intensity: data.lightSource.intensity ?? 1,
        })
        .returning();

      if (!inserted) throw new Error('Failed to create light source');

      io.to(mapRoom(data.mapId)).emit(EV.LIGHT_CREATE, {
        mapId: data.mapId,
        lightSource: toLightDto(inserted),
      });
    });
  });

  // ── light:update ───────────────────────────────────────────────────────────
  socket.on(EV.LIGHT_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = lightUpdatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [updated] = await db
        .update(lightSources)
        .set({
          ...(data.changes.lightType !== undefined && { lightType: data.changes.lightType }),
          ...(data.changes.position !== undefined && {
            positionX: data.changes.position.x,
            positionY: data.changes.position.y,
          }),
          ...(data.changes.brightRadius !== undefined && {
            brightRadius: data.changes.brightRadius,
          }),
          ...(data.changes.dimRadius !== undefined && { dimRadius: data.changes.dimRadius }),
          ...(data.changes.color !== undefined && { color: data.changes.color }),
          ...(data.changes.intensity !== undefined && { intensity: data.changes.intensity }),
          updatedAt: new Date(),
        })
        .where(and(eq(lightSources.id, data.lightSourceId), eq(lightSources.mapId, data.mapId)))
        .returning();

      if (!updated) throw new SocketAuthError('LIGHT_NOT_FOUND', 'Light source not found');

      io.to(mapRoom(data.mapId)).emit(EV.LIGHT_UPDATE, {
        mapId: data.mapId,
        lightSourceId: data.lightSourceId,
        changes: toLightDto(updated),
      });
    });
  });

  // ── light:delete ───────────────────────────────────────────────────────────
  socket.on(EV.LIGHT_DELETE, (payload) => {
    guard(socket, async () => {
      const data = lightDeletePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      await db
        .delete(lightSources)
        .where(and(eq(lightSources.id, data.lightSourceId), eq(lightSources.mapId, data.mapId)));

      io.to(mapRoom(data.mapId)).emit(EV.LIGHT_DELETE, {
        mapId: data.mapId,
        lightSourceId: data.lightSourceId,
      });
    });
  });

  // ── terrain:create ─────────────────────────────────────────────────────────
  socket.on(EV.TERRAIN_CREATE, (payload) => {
    guard(socket, async () => {
      const data = terrainCreatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [inserted] = await db
        .insert(terrainZones)
        .values({
          id: data.terrainZone.id ?? uuidv4(),
          mapId: data.mapId,
          shape: data.terrainZone.shape,
          points: data.terrainZone.points,
          difficulty: data.terrainZone.difficulty,
          label: data.terrainZone.label ?? null,
          color: data.terrainZone.color ?? '#888888',
          opacity: data.terrainZone.opacity ?? 0.4,
        })
        .returning();

      if (!inserted) throw new Error('Failed to create terrain zone');

      io.to(mapRoom(data.mapId)).emit(EV.TERRAIN_CREATE, {
        mapId: data.mapId,
        terrainZone: toTerrainDto(inserted),
      });
    });
  });

  // ── terrain:update ─────────────────────────────────────────────────────────
  socket.on(EV.TERRAIN_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = terrainUpdatePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      const [updated] = await db
        .update(terrainZones)
        .set({
          ...(data.changes.shape !== undefined && { shape: data.changes.shape }),
          ...(data.changes.points !== undefined && { points: data.changes.points }),
          ...(data.changes.difficulty !== undefined && { difficulty: data.changes.difficulty }),
          ...(data.changes.label !== undefined && { label: data.changes.label }),
          ...(data.changes.color !== undefined && { color: data.changes.color }),
          ...(data.changes.opacity !== undefined && { opacity: data.changes.opacity }),
          updatedAt: new Date(),
        })
        .where(and(eq(terrainZones.id, data.terrainZoneId), eq(terrainZones.mapId, data.mapId)))
        .returning();

      if (!updated) throw new SocketAuthError('TERRAIN_NOT_FOUND', 'Terrain zone not found');

      io.to(mapRoom(data.mapId)).emit(EV.TERRAIN_UPDATE, {
        mapId: data.mapId,
        terrainZoneId: data.terrainZoneId,
        changes: toTerrainDto(updated),
      });
    });
  });

  // ── terrain:delete ─────────────────────────────────────────────────────────
  socket.on(EV.TERRAIN_DELETE, (payload) => {
    guard(socket, async () => {
      const data = terrainDeletePayloadSchema.parse(payload);

      await assertMapDm(userId, data.mapId);

      const db = getDb();
      await db
        .delete(terrainZones)
        .where(and(eq(terrainZones.id, data.terrainZoneId), eq(terrainZones.mapId, data.mapId)));

      io.to(mapRoom(data.mapId)).emit(EV.TERRAIN_DELETE, {
        mapId: data.mapId,
        terrainZoneId: data.terrainZoneId,
      });
    });
  });

  // ── chat:message ───────────────────────────────────────────────────────────
  socket.on(EV.CHAT_MESSAGE, (payload) => {
    guard(socket, async () => {
      const data = chatMessagePayloadSchema.parse(payload);

      await assertCampaignMember(userId, data.campaignId);

      const roomSockets = await io.in(campaignRoom(data.campaignId)).fetchSockets();

      if (process.env.NODE_ENV !== 'production') {
        console.debug('[realtime] chat:message received', {
          campaignId: data.campaignId,
          mapId: data.mapId,
          userId,
          username,
          socketId: socket.id,
          pendingId: data.pendingId,
          type: data.type,
          content: data.content,
          whisperTo: data.whisperTo ?? [],
          roomMemberCount: roomSockets.length,
          roomMembers: roomSockets.map((memberSocket) => ({
            socketId: memberSocket.id,
            userId: memberSocket.data.userId,
            username: memberSocket.data.username,
          })),
        });
      }

      const message: ChatMessage = {
        id: uuidv4(),
        campaignId: data.campaignId,
        mapId: data.mapId,
        userId,
        username,
        type: data.type,
        content: data.content,
        whisperTo: data.whisperTo ?? [],
        diceRoll: null,
        createdAt: new Date().toISOString(),
        // Echo the client-supplied pendingId back so the sender can identify
        // and remove its optimistic local copy without relying on heuristics.
        pendingId: data.pendingId,
      };

      if (data.whisperTo && data.whisperTo.length > 0) {
        // Whisper: send only to sender and targeted sockets
        socket.emit(EV.CHAT_MESSAGE, { message });

        for (const targetUserId of data.whisperTo) {
          for (const s of roomSockets) {
            if (s.data.userId === targetUserId) {
              // Do not forward the sender's pendingId to whisper targets —
              // they have no local optimistic copy to reconcile.
              s.emit(EV.CHAT_MESSAGE, { message: { ...message, pendingId: undefined } });
            }
          }
        }
      } else {
        // Accumulate non-whisper messages in session history (without pendingId)
        appendChatMessage(data.campaignId, { ...message, pendingId: undefined });

        // Broadcast to each current room member explicitly so debug output can
        // confirm the intended recipients and avoid relying on implicit room state.
        for (const memberSocket of roomSockets) {
          const outgoingMessage =
            memberSocket.id === socket.id ? message : { ...message, pendingId: undefined };
          memberSocket.emit(EV.CHAT_MESSAGE, { message: outgoingMessage });
        }

        if (process.env.NODE_ENV !== 'production') {
          console.debug('[realtime] chat:message broadcast complete', {
            campaignId: data.campaignId,
            messageId: message.id,
            senderSocketId: socket.id,
            recipientSocketIds: roomSockets.map((memberSocket) => memberSocket.id),
          });
        }
      }
    });
  });

  // ── dice:roll ──────────────────────────────────────────────────────────────
  // Two-phase protocol:
  //   Phase 1: Roll dice server-side, emit dice:roll_ack to the roller's
  //            socket only (not the campaign room).  Store the pending result
  //            in pendingRolls keyed by messageId with a 15-second safety timer.
  //   Phase 2: When the roller's client sends dice:result (animation complete),
  //            flush the pending result as dice:roll_chat to the campaign room.
  //            If the roller never confirms, the safety timer auto-flushes.
  socket.on(EV.DICE_ROLL, (payload) => {
    guard(socket, async () => {
      const data = diceRollPayloadSchema.parse(payload);
      debugRT('RECV dice:roll', {
        expression: data.expression,
        campaignId: data.campaignId,
        userId,
        socketId: socket.id,
      });

      await assertCampaignMember(userId, data.campaignId);

      const roll = rollDice(data.expression);
      const messageId = uuidv4();
      const animationSeed = Math.floor(Math.random() * 0xffffffff);

      const message: ChatMessage = {
        id: messageId,
        campaignId: data.campaignId,
        mapId: data.mapId,
        userId,
        username,
        type: 'dice_roll',
        content: `${username} rolled ${data.expression}: ${roll.total}`,
        whisperTo: [],
        diceRoll: roll,
        createdAt: new Date().toISOString(),
      };

      // Safety auto-flush: if the roller never sends dice:result within
      // DICE_RESULT_TIMEOUT_MS, broadcast the chat message to everyone anyway
      // so the game isn't stuck.
      const timer = setTimeout(() => {
        const pending = pendingRolls.get(messageId);
        if (!pending) return;
        pendingRolls.delete(messageId);
        debugRT('TIMEOUT dice:result — auto-flushing', { messageId, campaignId: data.campaignId });
        // Accumulate in session history on timeout-flush too
        appendChatMessage(pending.campaignId, pending.message);
        io.to(campaignRoom(pending.campaignId)).emit(EV.DICE_ROLL_CHAT, {
          message: pending.message,
          roll: pending.roll,
        });
      }, DICE_RESULT_TIMEOUT_MS);

      pendingRolls.set(messageId, { message, roll, campaignId: data.campaignId, timer });

      debugRT('EMIT dice:roll_ack to roller only', {
        messageId,
        campaignId: data.campaignId,
        total: roll.total,
        socketId: socket.id,
      });
      // Phase 1: send the authoritative result only to the roller's socket.
      // Other clients will receive dice:roll_chat after the roller confirms.
      socket.emit(EV.DICE_ROLL_ACK, {
        messageId,
        roll,
        rollerUsername: username,
        campaignId: data.campaignId,
        animationSeed,
      });
    });
  });

  // ── dice:result ────────────────────────────────────────────────────────────
  // Roller's client emits this after the 3D animation completes (or immediately
  // if 3D dice are disabled).  We flush the pending roll as dice:roll_chat to
  // the entire campaign room so all players see the same result in chat.
  socket.on(EV.DICE_RESULT, (payload) => {
    guard(socket, async () => {
      const data = diceResultPayloadSchema.parse(payload);
      debugRT('RECV dice:result', {
        messageId: data.messageId,
        campaignId: data.campaignId,
        userId,
        socketId: socket.id,
      });

      await assertCampaignMember(userId, data.campaignId);

      const pending = pendingRolls.get(data.messageId);
      if (!pending) {
        // Already flushed by the safety timeout or a duplicate confirmation.
        debugRT('dice:result — pending roll not found (already flushed?)', {
          messageId: data.messageId,
        });
        return;
      }

      clearTimeout(pending.timer);
      pendingRolls.delete(data.messageId);

      // If the roller supplied physics-derived roll values (from the 3D
      // animation face-up results), use them to override the pre-rolled
      // server result.  This ensures animation faces = banner = chat for
      // every player.  Fall back to the original server roll when absent
      // (3D disabled, WebGL unavailable, or older client).
      const finalRoll = data.roll ?? pending.roll;

      // Rebuild the message when physics values override the server roll so
      // the content string and embedded diceRoll both reflect the final total.
      const finalMessage = data.roll
        ? {
            ...pending.message,
            content: `${pending.message.username} rolled ${finalRoll.expression}: ${finalRoll.total}`,
            diceRoll: finalRoll,
          }
        : pending.message;

      debugRT('BROADCAST dice:roll_chat', {
        messageId: data.messageId,
        campaignId: data.campaignId,
        total: finalRoll.total,
        physicsOverride: !!data.roll,
      });

      // Accumulate dice roll in session history
      appendChatMessage(data.campaignId, finalMessage);

      io.to(campaignRoom(data.campaignId)).emit(EV.DICE_ROLL_CHAT, {
        message: finalMessage,
        roll: finalRoll,
      });
    });
  });

  // ── cursor:move ────────────────────────────────────────────────────────────
  socket.on(EV.CURSOR_MOVE, (payload) => {
    guard(socket, async () => {
      const data = cursorMovePayloadSchema.parse(payload);

      // Broadcast to everyone else in the map room (exclude sender)
      socket.to(mapRoom(data.mapId)).emit(EV.CURSOR_MOVE, {
        userId,
        username,
        mapId: data.mapId,
        position: data.position,
      });
    });
  });

  // ── map:change ─────────────────────────────────────────────────────────────
  // DM-only: sets the campaign's active map and broadcasts to all campaign members.
  socket.on(EV.MAP_CHANGE, (payload) => {
    guard(socket, async () => {
      const data = mapChangePayloadSchema.parse(payload);
      debugRT('RECV map:change', {
        campaignId: data.campaignId,
        newMapId: data.mapId,
        userId,
        socketId: socket.id,
      });

      // Only the campaign DM may change the active map
      await assertCampaignDm(userId, data.campaignId);

      const db = getDb();

      if (data.mapId !== null) {
        // Verify map belongs to the campaign
        const map = await db.query.maps.findFirst({
          where: eq(maps.id, data.mapId),
        });

        if (!map) {
          throw new SocketAuthError('MAP_NOT_FOUND', 'Map not found');
        }

        if (map.campaignId !== data.campaignId) {
          throw new SocketAuthError('MAP_NOT_IN_CAMPAIGN', 'Map does not belong to this campaign');
        }
      }

      // Persist the change
      await db
        .update(campaigns)
        .set({ activeMapId: data.mapId, updatedAt: new Date() })
        .where(eq(campaigns.id, data.campaignId));

      // Broadcast to all sockets in the campaign room (including sender)
      const mapChangeRecipients = await io.in(campaignRoom(data.campaignId)).fetchSockets();
      debugRT('BROADCAST map:change', {
        campaignId: data.campaignId,
        newMapId: data.mapId,
        recipientCount: mapChangeRecipients.length,
        recipientSocketIds: mapChangeRecipients.map((s) => s.id),
      });
      io.to(campaignRoom(data.campaignId)).emit(EV.MAP_CHANGE, {
        campaignId: data.campaignId,
        mapId: data.mapId,
      });
    });
  });

  // ── initiative:set ─────────────────────────────────────────────────────────
  // Any campaign member may emit this — the DM uses it to set the full order,
  // and players use it when rolling their own initiative from the HUD.
  // The server broadcasts the received order to all clients in the map room
  // as initiative:update. No DB persistence — initiative is session-only.
  socket.on(EV.INITIATIVE_SET, (payload) => {
    guard(socket, async () => {
      const data = initiativeSetPayloadSchema.parse(payload);
      debugRT('RECV initiative:set', {
        mapId: data.mapId,
        entryCount: data.entries.length,
        userId,
        socketId: socket.id,
      });

      await assertMapMember(userId, data.mapId);

      // Persist in-memory so refreshing clients receive the current order.
      mapInitiative.set(data.mapId, data.entries);

      debugRT('BROADCAST initiative:update', {
        mapId: data.mapId,
        entryCount: data.entries.length,
      });
      io.to(mapRoom(data.mapId)).emit(EV.INITIATIVE_UPDATE, {
        mapId: data.mapId,
        entries: data.entries,
      });
    });
  });

  // ── combat:start ───────────────────────────────────────────────────────────
  // DM-only: marks combat as active for the map and broadcasts to all clients.
  // From this point on, the initiative tracker is visible to all players.
  socket.on(EV.COMBAT_START, (payload) => {
    guard(socket, async () => {
      const data = combatStartPayloadSchema.parse(payload);
      debugRT('RECV combat:start', { mapId: data.mapId, userId, socketId: socket.id });

      await assertMapDm(userId, data.mapId);

      mapCombatActive.set(data.mapId, true);

      debugRT('BROADCAST combat:started', { mapId: data.mapId });
      io.to(mapRoom(data.mapId)).emit(EV.COMBAT_STARTED, { mapId: data.mapId });
    });
  });

  // ── combat:end ─────────────────────────────────────────────────────────────
  // DM-only: marks combat as inactive, clears the initiative order, and
  // broadcasts to all clients so they hide the initiative tracker.
  socket.on(EV.COMBAT_END, (payload) => {
    guard(socket, async () => {
      const data = combatEndPayloadSchema.parse(payload);
      debugRT('RECV combat:end', { mapId: data.mapId, userId, socketId: socket.id });

      await assertMapDm(userId, data.mapId);

      mapCombatActive.set(data.mapId, false);
      mapInitiative.set(data.mapId, []);
      // Clear HP overrides when combat ends
      mapTokenHp.delete(data.mapId);

      debugRT('BROADCAST combat:ended', { mapId: data.mapId });
      io.to(mapRoom(data.mapId)).emit(EV.COMBAT_ENDED, { mapId: data.mapId });
    });
  });

  // ── token:hp_update ─────────────────────────────────────────────────────────
  // DM-only: sets HP overrides for one or more tokens on the map.
  // Updates are merged into the per-map HP table and broadcast to all clients.
  // For player tokens the DM may override current HP but not max HP (max comes
  // from character data). For NPC/object tokens both current and max may be set.
  socket.on(EV.TOKEN_HP_UPDATE, (payload) => {
    guard(socket, async () => {
      const data = tokenHpUpdatePayloadSchema.parse(payload);
      debugRT('RECV token:hp_update', {
        mapId: data.mapId,
        tokenCount: Object.keys(data.updates).length,
        userId,
        socketId: socket.id,
      });

      await assertMapDm(userId, data.mapId);

      // Merge new HP values into the in-memory HP table for this map.
      const existing = mapTokenHp.get(data.mapId) ?? {};
      const merged = { ...existing, ...data.updates };
      mapTokenHp.set(data.mapId, merged);

      debugRT('BROADCAST token:hp_broadcast', {
        mapId: data.mapId,
        tokenCount: Object.keys(merged).length,
      });
      io.to(mapRoom(data.mapId)).emit(EV.TOKEN_HP_BROADCAST, {
        mapId: data.mapId,
        tokenHpMap: merged,
      });
    });
  });

  // ── session:start ────────────────────────────────────────────────────────────
  // DM-only: starts a game session for the campaign.  The server emits
  // SESSION_STARTED to ALL clients in the campaign room with an empty chat
  // history.  From this point chat messages are accumulated server-side.
  socket.on(EV.SESSION_START, (payload) => {
    guard(socket, async () => {
      const data = sessionStartPayloadSchema.parse(payload);
      debugRT('RECV session:start', { campaignId: data.campaignId, userId, socketId: socket.id });

      await assertCampaignDm(userId, data.campaignId);

      const sess = startSession(data.campaignId);

      // Look up the current activeMapId so all clients (including those
      // already in the room) get it without an extra HTTP round-trip.
      const db = getDb();
      const campaign = await db.query.campaigns.findFirst({
        where: eq(campaigns.id, data.campaignId),
        columns: { activeMapId: true },
      });

      debugRT('BROADCAST session:started', { campaignId: data.campaignId });
      io.to(campaignRoom(data.campaignId)).emit(EV.SESSION_STARTED, {
        campaignId: data.campaignId,
        startedAt: sess.startedAt.toISOString(),
        chatHistory: [],
        activeMapId: campaign?.activeMapId ?? null,
      });
    });
  });

  // ── session:end ──────────────────────────────────────────────────────────────
  // DM-only: ends the game session for the campaign.  Chat history is cleared
  // and SESSION_ENDED is broadcast to all clients in the campaign room.
  socket.on(EV.SESSION_END, (payload) => {
    guard(socket, async () => {
      const data = sessionEndPayloadSchema.parse(payload);
      debugRT('RECV session:end', { campaignId: data.campaignId, userId, socketId: socket.id });

      await assertCampaignDm(userId, data.campaignId);

      endSession(data.campaignId);

      debugRT('BROADCAST session:ended', { campaignId: data.campaignId });
      io.to(campaignRoom(data.campaignId)).emit(EV.SESSION_ENDED, {
        campaignId: data.campaignId,
      });
    });
  });

  // ── map:ping ────────────────────────────────────────────────────────────────
  // Any user can place a visible ping on the map. The server broadcasts it to
  // all clients in the map room (including the sender) with a server-generated id.
  socket.on(EV.MAP_PING, (payload) => {
    guard(socket, async () => {
      const data = mapPingPayloadSchema.parse(payload);
      const pingId = crypto.randomUUID();
      io.to(mapRoom(data.mapId)).emit(EV.MAP_PING_BROADCAST, {
        pingId,
        userId,
        username,
        mapId: data.mapId,
        position: data.position,
        color: data.color ?? null,
      });
    });
  });

  // ── ping ───────────────────────────────────────────────────────────────────
  socket.on(EV.PING, () => {
    socket.emit(EV.PONG);
  });

  // ── rest:long ─────────────────────────────────────────────────────────────
  // DM-only: applies a long rest to all characters in the campaign.
  // Restores HP, spell slots, resources and features with long_rest recharge.
  socket.on(EV.LONG_REST, (payload) => {
    guard(socket, async () => {
      const data = longRestPayloadSchema.parse(payload);
      debugRT('RECV rest:long', { campaignId: data.campaignId, userId, socketId: socket.id });

      await assertCampaignDm(userId, data.campaignId);

      const characterCount = await longRestAllCharacters(data.campaignId);

      debugRT('BROADCAST rest:long_completed', {
        campaignId: data.campaignId,
        characterCount,
      });
      io.to(campaignRoom(data.campaignId)).emit(EV.LONG_REST_COMPLETED, {
        campaignId: data.campaignId,
        characterCount,
        restoredAt: new Date().toISOString(),
      });
    });
  });

  // ── rest:short ────────────────────────────────────────────────────────────
  // DM-only: applies a short rest to all characters in the campaign.
  // Restores short-rest resources/features and Warlock spell slots.
  socket.on(EV.SHORT_REST, (payload) => {
    guard(socket, async () => {
      const data = shortRestPayloadSchema.parse(payload);
      debugRT('RECV rest:short', { campaignId: data.campaignId, userId, socketId: socket.id });

      await assertCampaignDm(userId, data.campaignId);

      const characterCount = await shortRestAllCharacters(data.campaignId);

      debugRT('BROADCAST rest:short_completed', {
        campaignId: data.campaignId,
        characterCount,
      });
      io.to(campaignRoom(data.campaignId)).emit(EV.SHORT_REST_COMPLETED, {
        campaignId: data.campaignId,
        characterCount,
        restoredAt: new Date().toISOString(),
      });
    });
  });

  // ── disconnect ─────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    // Collect campaign IDs from joined rooms for presence cleanup
    const campaignIds = new Set<string>();
    for (const room of socket.rooms) {
      if (room.startsWith('campaign:')) {
        campaignIds.add(room.slice('campaign:'.length));
      }
    }

    removePresence(userId);

    // Broadcast departure to each campaign the user was in and check inactivity
    for (const cId of campaignIds) {
      const presence = getCampaignPresence(cId);
      io.to(campaignRoom(cId)).emit(EV.PRESENCE_UPDATE, {
        campaignId: cId,
        users: presence,
      });

      // Check if the campaign room is now empty — if so, arm inactivity timer
      // We use a small delay because the socket hasn't fully left its rooms yet
      // at disconnect time; fetching sockets will still include this socket.
      setTimeout(() => {
        io.in(campaignRoom(cId))
          .fetchSockets()
          .then((sockets) => {
            if (sockets.length === 0) {
              onLobbyEmpty(cId);
            }
          })
          .catch(() => {
            /* ignore */
          });
      }, 500);
    }
  });
}
