// ---------------------------------------------------------------------------
// Maps routes — Milestones 3-4
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'crypto';
import { createWriteStream, mkdirSync } from 'fs';
import { resolve, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import {
  createMapSchema,
  updateMapSchema,
  createTokenSchema,
  updateTokenSchema,
  createFogRegionSchema,
  updateFogRegionSchema,
  createWallSchema,
  updateWallSchema,
  createLightSourceSchema,
  updateLightSourceSchema,
  createTerrainZoneSchema,
  updateTerrainZoneSchema,
  WS_EVENTS,
} from '@nomenomen/shared';
import { env } from '../../config/index.js';
import { getIO } from '../realtime/realtime.server.js';
import { mapRoom } from '../realtime/realtime.types.js';

import * as mapsService from './maps.service.js';
import {
  analyzeGridFromImage,
  parseGridFromFilename,
  computeFallbackGrid,
  getImageDimensions,
  type GridDetectionResult,
} from './grid-detection.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

// ── Route param/body types ─────────────────────────────────────────────────

interface CampaignParams {
  campaignId: string;
}

interface MapParams {
  mapId: string;
}

interface TokenParams {
  mapId: string;
  tokenId: string;
}

interface FogRegionParams {
  mapId: string;
  fogRegionId: string;
}

interface WallParams {
  mapId: string;
  wallId: string;
}

interface LightSourceParams {
  mapId: string;
  lightSourceId: string;
}

interface TerrainZoneParams {
  mapId: string;
  terrainZoneId: string;
}

// ── Maps routes ────────────────────────────────────────────────────────────

export default async function mapsRoutes(app: FastifyInstance) {
  // All map routes require authentication
  app.addHook('preHandler', app.authenticate);

  // ══════════════════════════════════════════════════════════════════════════
  // MAP CRUD — /campaigns/:campaignId/maps
  // ══════════════════════════════════════════════════════════════════════════

  // GET /campaigns/:campaignId/maps — List all maps in campaign
  app.get<{ Params: CampaignParams }>('/campaigns/:campaignId/maps', async (request, reply) => {
    const userId = request.user.sub;
    const { campaignId } = request.params;
    const result = await mapsService.listMaps(userId, campaignId);
    return reply.send(result);
  });

  // POST /campaigns/:campaignId/maps — Create a new map
  app.post<{ Params: CampaignParams; Body: unknown }>(
    '/campaigns/:campaignId/maps',
    async (request, reply) => {
      const userId = request.user.sub;
      const { campaignId } = request.params;
      const body = createMapSchema.parse(request.body);
      const result = await mapsService.createMap(userId, campaignId, body);
      return reply.status(201).send(result);
    },
  );

  // GET /maps/:mapId — Get a map with all entities (standalone route)
  app.get<{ Params: MapParams }>('/maps/:mapId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.getMap(userId, mapId);
    return reply.send(result);
  });

  // GET /campaigns/:campaignId/maps/:mapId — Get a map (campaign-scoped alias, used by client)
  app.get<{ Params: CampaignParams & MapParams }>(
    '/campaigns/:campaignId/maps/:mapId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const result = await mapsService.getMap(userId, mapId);
      return reply.send(result);
    },
  );

  // PATCH /maps/:mapId — Update a map
  app.patch<{ Params: MapParams; Body: unknown }>('/maps/:mapId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const body = updateMapSchema.parse(request.body);
    const result = await mapsService.updateMap(userId, mapId, body);
    return reply.send(result);
  });

  // DELETE /maps/:mapId — Delete a map
  app.delete<{ Params: MapParams }>('/maps/:mapId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    await mapsService.deleteMap(userId, mapId);
    return reply.status(204).send();
  });

  // POST /maps/:mapId/image — Upload a map background image (multipart)
  app.post<{ Params: MapParams }>('/maps/:mapId/image', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;

    // Verify user has access to this map (will throw if not)
    await mapsService.getMap(userId, mapId);

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: 'No file uploaded',
      });
    }

    if (!ALLOWED_MIME.has(data.mimetype)) {
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: `Unsupported image type: ${data.mimetype}. Allowed: png, jpeg, webp, gif, svg`,
      });
    }

    // Determine upload directory and ensure it exists
    const config = env();
    const uploadDir = resolve(__dirname, '../../..', config.UPLOAD_DIR, 'maps');
    mkdirSync(uploadDir, { recursive: true });

    // Generate a unique filename
    const ext = extname(data.filename) || '.png';
    const filename = `${mapId}-${randomUUID()}${ext}`;
    const filePath = resolve(uploadDir, filename);

    // Stream file to disk
    await pipeline(data.file, createWriteStream(filePath));

    // Check if the stream was truncated (file too large)
    if (data.file.truncated) {
      // Clean up the partial file
      const { unlink } = await import('fs/promises');
      await unlink(filePath).catch(() => {});
      return reply.status(413).send({
        statusCode: 413,
        error: 'Payload Too Large',
        message: 'File exceeds the 20 MB limit',
      });
    }

    // Persist the relative URL to the map record
    const relativeUrl = `/uploads/maps/${filename}`;

    // ── Three-tier grid detection cascade ──────────────────────────────────
    // Tier 1: filename  — parse NNxNN from the original client filename
    // Tier 2: detection — autocorrelation on pixel darkness projections
    // Tier 3: fallback  — 70 px cells, scaled up for very large images
    //
    // All tiers are non-blocking — any failure is swallowed so the upload
    // always succeeds.  The result (including all 5 grid fields) is always
    // written to the map record, ensuring the image is never stretched.

    let gridResult: GridDetectionResult | null = null;

    try {
      // Get image dimensions first — needed by tier-1 and tier-3
      const dims = await getImageDimensions(filePath);

      // Tier 1: parse NNxNN from the original client filename
      if (dims) {
        gridResult = parseGridFromFilename(data.filename, dims.width, dims.height);
        if (gridResult) {
          request.log.info(
            {
              filename: data.filename,
              cellPx: gridResult.cellPx,
              cellCountX: gridResult.cellCountX,
              cellCountY: gridResult.cellCountY,
            },
            'grid-detection: tier-1 filename',
          );
        }
      }

      // Tier 2: autocorrelation — only when filename tier didn't fire
      if (!gridResult) {
        const detected = await analyzeGridFromImage(filePath);
        if (detected && detected.confidence !== 'low') {
          gridResult = detected;
          request.log.info(
            {
              confidence: detected.confidence,
              cellPx: detected.cellPx,
              cellCountX: detected.cellCountX,
              cellCountY: detected.cellCountY,
            },
            'grid-detection: tier-2 autocorrelation',
          );
        }
      }

      // Tier 3: fallback — always fires when tiers 1–2 produced nothing
      if (!gridResult && dims) {
        gridResult = computeFallbackGrid(dims);
        request.log.info(
          {
            cellPx: gridResult.cellPx,
            cellCountX: gridResult.cellCountX,
            cellCountY: gridResult.cellCountY,
          },
          'grid-detection: tier-3 fallback',
        );
      }
    } catch (err) {
      // Detection is best-effort; never block the upload response
      request.log.warn({ err }, 'grid-detection failed — using no grid update');
    }

    // Always persist all 5 grid fields (imageUrl + grid params) so the image
    // is displayed at its correct aspect ratio, never stretched.
    const result = await mapsService.updateMap(userId, mapId, {
      imageUrl: relativeUrl,
      ...(gridResult
        ? {
            gridCellPx: gridResult.cellPx,
            gridOffsetX: gridResult.offsetX,
            gridOffsetY: gridResult.offsetY,
            gridWidth: gridResult.cellCountX,
            gridHeight: gridResult.cellCountY,
          }
        : {}),
    });

    // Expose grid detection metadata to the client for toast/feedback
    const gridDetection = gridResult
      ? {
          source: gridResult.source,
          confidence: gridResult.confidence,
          cellPx: gridResult.cellPx,
          offsetX: gridResult.offsetX,
          offsetY: gridResult.offsetY,
          cellCountX: gridResult.cellCountX,
          cellCountY: gridResult.cellCountY,
        }
      : null;

    return reply.send({ ...result, gridDetection });
  });

  // ══════════════════════════════════════════════════════════════════════════
  // TOKEN CRUD — /maps/:mapId/tokens
  // Also registered as /campaigns/:campaignId/maps/:mapId/tokens for the
  // client-side map.service which uses the campaign-scoped URL pattern.
  // ══════════════════════════════════════════════════════════════════════════

  // GET /maps/:mapId/tokens — List all tokens on map
  app.get<{ Params: MapParams }>('/maps/:mapId/tokens', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.listTokens(userId, mapId);
    return reply.send(result);
  });

  // GET /campaigns/:campaignId/maps/:mapId/tokens — Campaign-scoped alias
  app.get<{ Params: CampaignParams & MapParams }>(
    '/campaigns/:campaignId/maps/:mapId/tokens',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const result = await mapsService.listTokens(userId, mapId);
      return reply.send(result);
    },
  );

  // POST /maps/:mapId/tokens — Create a token
  app.post<{ Params: MapParams; Body: unknown }>('/maps/:mapId/tokens', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const body = createTokenSchema.parse(request.body);
    const result = await mapsService.createToken(userId, mapId, body);
    // Broadcast token:create to all clients in the map room so every player
    // sees the new token without a page refresh.
    try {
      const io = getIO();
      const sockets = await io.in(mapRoom(mapId)).fetchSockets();
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[maps.routes] HTTP POST token:create → broadcast', {
          tokenId: result.token.id,
          mapId,
          recipientCount: sockets.length,
          recipientSocketIds: sockets.map((s) => s.id),
        });
      }
      io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_CREATE, {
        mapId,
        token: result.token,
      });
    } catch {
      /* Socket.io may not be ready in test environments */
    }
    return reply.status(201).send(result);
  });

  // POST /campaigns/:campaignId/maps/:mapId/tokens — Campaign-scoped alias
  app.post<{ Params: CampaignParams & MapParams; Body: unknown }>(
    '/campaigns/:campaignId/maps/:mapId/tokens',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const body = createTokenSchema.parse(request.body);
      const result = await mapsService.createToken(userId, mapId, body);
      // Broadcast to all clients in the map room
      try {
        const io = getIO();
        const sockets = await io.in(mapRoom(mapId)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[maps.routes] HTTP POST token:create (campaign-scoped) → broadcast', {
            tokenId: result.token.id,
            mapId,
            recipientCount: sockets.length,
            recipientSocketIds: sockets.map((s) => s.id),
          });
        }
        io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_CREATE, {
          mapId,
          token: result.token,
        });
      } catch {
        /* Socket.io may not be ready in test environments */
      }
      return reply.status(201).send(result);
    },
  );

  // GET /maps/:mapId/tokens/:tokenId — Get a single token
  app.get<{ Params: TokenParams }>('/maps/:mapId/tokens/:tokenId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId, tokenId } = request.params;
    const result = await mapsService.getToken(userId, mapId, tokenId);
    return reply.send(result);
  });

  // PATCH /maps/:mapId/tokens/:tokenId — Update a token
  app.patch<{ Params: TokenParams; Body: unknown }>(
    '/maps/:mapId/tokens/:tokenId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, tokenId } = request.params;
      const body = updateTokenSchema.parse(request.body);
      const result = await mapsService.updateToken(userId, mapId, tokenId, body);
      try {
        const io = getIO();
        const sockets = await io.in(mapRoom(mapId)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[maps.routes] HTTP PATCH token:update → broadcast', {
            tokenId,
            mapId,
            recipientCount: sockets.length,
            recipientSocketIds: sockets.map((s) => s.id),
          });
        }
        io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_UPDATE, {
          mapId,
          tokenId,
          changes: result.token,
        });
      } catch {
        /* Socket.io may not be ready in test environments */
      }
      return reply.send(result);
    },
  );

  // PATCH /campaigns/:campaignId/maps/:mapId/tokens/:tokenId — Campaign-scoped alias
  app.patch<{ Params: CampaignParams & TokenParams; Body: unknown }>(
    '/campaigns/:campaignId/maps/:mapId/tokens/:tokenId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, tokenId } = request.params;
      const body = updateTokenSchema.parse(request.body);
      const result = await mapsService.updateToken(userId, mapId, tokenId, body);
      try {
        const io = getIO();
        const sockets = await io.in(mapRoom(mapId)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[maps.routes] HTTP PATCH token:update (campaign-scoped) → broadcast', {
            tokenId,
            mapId,
            recipientCount: sockets.length,
            recipientSocketIds: sockets.map((s) => s.id),
          });
        }
        io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_UPDATE, {
          mapId,
          tokenId,
          changes: result.token,
        });
      } catch {
        /* Socket.io may not be ready in test environments */
      }
      return reply.send(result);
    },
  );

  // DELETE /maps/:mapId/tokens/:tokenId — Delete a token
  app.delete<{ Params: TokenParams }>('/maps/:mapId/tokens/:tokenId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId, tokenId } = request.params;
    await mapsService.deleteToken(userId, mapId, tokenId);
    try {
      const io = getIO();
      const sockets = await io.in(mapRoom(mapId)).fetchSockets();
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[maps.routes] HTTP DELETE token:delete → broadcast', {
          tokenId,
          mapId,
          recipientCount: sockets.length,
          recipientSocketIds: sockets.map((s) => s.id),
        });
      }
      io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_DELETE, { mapId, tokenId });
    } catch {
      /* Socket.io may not be ready */
    }
    return reply.status(204).send();
  });

  // DELETE /campaigns/:campaignId/maps/:mapId/tokens/:tokenId — Campaign-scoped alias
  app.delete<{ Params: CampaignParams & TokenParams }>(
    '/campaigns/:campaignId/maps/:mapId/tokens/:tokenId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, tokenId } = request.params;
      await mapsService.deleteToken(userId, mapId, tokenId);
      try {
        const io = getIO();
        const sockets = await io.in(mapRoom(mapId)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[maps.routes] HTTP DELETE token:delete (campaign-scoped) → broadcast', {
            tokenId,
            mapId,
            recipientCount: sockets.length,
            recipientSocketIds: sockets.map((s) => s.id),
          });
        }
        io.to(mapRoom(mapId)).emit(WS_EVENTS.TOKEN_DELETE, { mapId, tokenId });
      } catch {
        /* Socket.io may not be ready */
      }
      return reply.status(204).send();
    },
  );

  // ══════════════════════════════════════════════════════════════════════════
  // FOG REGION CRUD — /maps/:mapId/fog-regions
  // ══════════════════════════════════════════════════════════════════════════

  // GET /maps/:mapId/fog-regions — List all fog regions
  app.get<{ Params: MapParams }>('/maps/:mapId/fog-regions', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.listFogRegions(userId, mapId);
    return reply.send(result);
  });

  // POST /maps/:mapId/fog-regions — Create a fog region
  app.post<{ Params: MapParams; Body: unknown }>(
    '/maps/:mapId/fog-regions',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const body = createFogRegionSchema.parse(request.body);
      const result = await mapsService.createFogRegion(userId, mapId, body);
      return reply.status(201).send(result);
    },
  );

  // GET /maps/:mapId/fog-regions/:fogRegionId — Get a single fog region
  app.get<{ Params: FogRegionParams }>(
    '/maps/:mapId/fog-regions/:fogRegionId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, fogRegionId } = request.params;
      const result = await mapsService.getFogRegion(userId, mapId, fogRegionId);
      return reply.send(result);
    },
  );

  // PATCH /maps/:mapId/fog-regions/:fogRegionId — Update a fog region
  app.patch<{ Params: FogRegionParams; Body: unknown }>(
    '/maps/:mapId/fog-regions/:fogRegionId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, fogRegionId } = request.params;
      const body = updateFogRegionSchema.parse(request.body);
      const result = await mapsService.updateFogRegion(userId, mapId, fogRegionId, body);
      return reply.send(result);
    },
  );

  // DELETE /maps/:mapId/fog-regions/:fogRegionId — Delete a fog region
  app.delete<{ Params: FogRegionParams }>(
    '/maps/:mapId/fog-regions/:fogRegionId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, fogRegionId } = request.params;
      await mapsService.deleteFogRegion(userId, mapId, fogRegionId);
      return reply.status(204).send();
    },
  );

  // ══════════════════════════════════════════════════════════════════════════
  // WALL CRUD — /maps/:mapId/walls
  // ══════════════════════════════════════════════════════════════════════════

  // GET /maps/:mapId/walls — List all walls
  app.get<{ Params: MapParams }>('/maps/:mapId/walls', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.listWalls(userId, mapId);
    return reply.send(result);
  });

  // POST /maps/:mapId/walls — Create a wall
  app.post<{ Params: MapParams; Body: unknown }>('/maps/:mapId/walls', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const body = createWallSchema.parse(request.body);
    const result = await mapsService.createWall(userId, mapId, body);
    return reply.status(201).send(result);
  });

  // GET /maps/:mapId/walls/:wallId — Get a single wall
  app.get<{ Params: WallParams }>('/maps/:mapId/walls/:wallId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId, wallId } = request.params;
    const result = await mapsService.getWall(userId, mapId, wallId);
    return reply.send(result);
  });

  // PATCH /maps/:mapId/walls/:wallId — Update a wall
  app.patch<{ Params: WallParams; Body: unknown }>(
    '/maps/:mapId/walls/:wallId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, wallId } = request.params;
      const body = updateWallSchema.parse(request.body);
      const result = await mapsService.updateWall(userId, mapId, wallId, body);
      return reply.send(result);
    },
  );

  // DELETE /maps/:mapId/walls/:wallId — Delete a wall
  app.delete<{ Params: WallParams }>('/maps/:mapId/walls/:wallId', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId, wallId } = request.params;
    await mapsService.deleteWall(userId, mapId, wallId);
    return reply.status(204).send();
  });

  // ══════════════════════════════════════════════════════════════════════════
  // LIGHT SOURCE CRUD — /maps/:mapId/light-sources
  // ══════════════════════════════════════════════════════════════════════════

  // GET /maps/:mapId/light-sources — List all light sources
  app.get<{ Params: MapParams }>('/maps/:mapId/light-sources', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.listLightSources(userId, mapId);
    return reply.send(result);
  });

  // POST /maps/:mapId/light-sources — Create a light source
  app.post<{ Params: MapParams; Body: unknown }>(
    '/maps/:mapId/light-sources',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const body = createLightSourceSchema.parse(request.body);
      const result = await mapsService.createLightSource(userId, mapId, body);
      return reply.status(201).send(result);
    },
  );

  // GET /maps/:mapId/light-sources/:lightSourceId — Get a single light source
  app.get<{ Params: LightSourceParams }>(
    '/maps/:mapId/light-sources/:lightSourceId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, lightSourceId } = request.params;
      const result = await mapsService.getLightSource(userId, mapId, lightSourceId);
      return reply.send(result);
    },
  );

  // PATCH /maps/:mapId/light-sources/:lightSourceId — Update a light source
  app.patch<{ Params: LightSourceParams; Body: unknown }>(
    '/maps/:mapId/light-sources/:lightSourceId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, lightSourceId } = request.params;
      const body = updateLightSourceSchema.parse(request.body);
      const result = await mapsService.updateLightSource(userId, mapId, lightSourceId, body);
      return reply.send(result);
    },
  );

  // DELETE /maps/:mapId/light-sources/:lightSourceId — Delete a light source
  app.delete<{ Params: LightSourceParams }>(
    '/maps/:mapId/light-sources/:lightSourceId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, lightSourceId } = request.params;
      await mapsService.deleteLightSource(userId, mapId, lightSourceId);
      return reply.status(204).send();
    },
  );

  // ══════════════════════════════════════════════════════════════════════════
  // TERRAIN ZONE CRUD — /maps/:mapId/terrain-zones
  // ══════════════════════════════════════════════════════════════════════════

  // GET /maps/:mapId/terrain-zones — List all terrain zones
  app.get<{ Params: MapParams }>('/maps/:mapId/terrain-zones', async (request, reply) => {
    const userId = request.user.sub;
    const { mapId } = request.params;
    const result = await mapsService.listTerrainZones(userId, mapId);
    return reply.send(result);
  });

  // POST /maps/:mapId/terrain-zones — Create a terrain zone
  app.post<{ Params: MapParams; Body: unknown }>(
    '/maps/:mapId/terrain-zones',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId } = request.params;
      const body = createTerrainZoneSchema.parse(request.body);
      const result = await mapsService.createTerrainZone(userId, mapId, body);
      return reply.status(201).send(result);
    },
  );

  // GET /maps/:mapId/terrain-zones/:terrainZoneId — Get a single terrain zone
  app.get<{ Params: TerrainZoneParams }>(
    '/maps/:mapId/terrain-zones/:terrainZoneId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, terrainZoneId } = request.params;
      const result = await mapsService.getTerrainZone(userId, mapId, terrainZoneId);
      return reply.send(result);
    },
  );

  // PATCH /maps/:mapId/terrain-zones/:terrainZoneId — Update a terrain zone
  app.patch<{ Params: TerrainZoneParams; Body: unknown }>(
    '/maps/:mapId/terrain-zones/:terrainZoneId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, terrainZoneId } = request.params;
      const body = updateTerrainZoneSchema.parse(request.body);
      const result = await mapsService.updateTerrainZone(userId, mapId, terrainZoneId, body);
      return reply.send(result);
    },
  );

  // DELETE /maps/:mapId/terrain-zones/:terrainZoneId — Delete a terrain zone
  app.delete<{ Params: TerrainZoneParams }>(
    '/maps/:mapId/terrain-zones/:terrainZoneId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { mapId, terrainZoneId } = request.params;
      await mapsService.deleteTerrainZone(userId, mapId, terrainZoneId);
      return reply.status(204).send();
    },
  );
}
