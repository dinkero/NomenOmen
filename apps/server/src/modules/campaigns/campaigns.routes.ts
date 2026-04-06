// ---------------------------------------------------------------------------
// Campaigns routes — Milestone 1
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import {
  createCampaignSchema,
  updateCampaignSchema,
  joinCampaignSchema,
  transferDmSchema,
  setActiveMapSchema,
  assignCharacterSchema,
} from '@nomenomen/shared';

import * as campaignsService from './campaigns.service.js';
import { getIO } from '../realtime/realtime.server.js';
import { campaignRoom } from '../realtime/realtime.types.js';
import { WS_EVENTS } from '@nomenomen/shared';

// Route param/body types
interface CampaignParams {
  id: string;
}

interface PlayerParams {
  id: string;
  userId: string;
}

interface CreateCampaignBody {
  name: string;
  description?: string;
}

interface UpdateCampaignBody {
  name?: string;
  description?: string;
  status?: 'active' | 'paused' | 'completed';
}

interface JoinCampaignBody {
  inviteCode: string;
}

interface TransferDmBody {
  newDmUserId: string;
}

interface SetActiveMapBody {
  mapId: string | null;
}

interface AssignCharacterBody {
  characterId: string | null;
}

export default async function campaignsRoutes(app: FastifyInstance) {
  // All campaign routes require authentication
  app.addHook('preHandler', app.authenticate);

  // ── GET /campaigns ─────────────────────────────────────────────────────────
  app.get('/', async (request, reply) => {
    const userId = request.user.sub;
    const result = await campaignsService.listCampaigns(userId);
    return reply.send(result);
  });

  // ── POST /campaigns ────────────────────────────────────────────────────────
  app.post<{ Body: CreateCampaignBody }>('/', async (request, reply) => {
    const userId = request.user.sub;
    const body = createCampaignSchema.parse(request.body);
    const result = await campaignsService.createCampaign(userId, body);
    return reply.status(201).send(result);
  });

  // ── GET /campaigns/:id ─────────────────────────────────────────────────────
  app.get<{ Params: CampaignParams }>('/:id', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await campaignsService.getCampaign(userId, id);
    return reply.send(result);
  });

  // ── PATCH /campaigns/:id ───────────────────────────────────────────────────
  app.patch<{ Params: CampaignParams; Body: UpdateCampaignBody }>(
    '/:id',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = updateCampaignSchema.parse(request.body);
      const result = await campaignsService.updateCampaign(userId, id, body);
      return reply.send(result);
    },
  );

  // ── DELETE /campaigns/:id ──────────────────────────────────────────────────
  app.delete<{ Params: CampaignParams }>('/:id', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    try {
      await campaignsService.deleteCampaign(userId, id);
      return reply.status(204).send();
    } catch (err) {
      app.log.error({ err, campaignId: id, userId }, 'Campaign delete failed');
      throw err;
    }
  });

  // ── POST /campaigns/join — Join by invite code only (no campaign ID needed)
  app.post<{ Body: JoinCampaignBody }>(
    '/join',
    async (request, reply) => {
      const userId = request.user.sub;
      const body = joinCampaignSchema.parse(request.body);
      const result = await campaignsService.joinCampaignByCode(
        userId,
        body.inviteCode,
      );
      return reply.status(201).send(result);
    },
  );

  // ── POST /campaigns/:id/join ── Legacy route (invite code + campaign ID)
  app.post<{ Params: CampaignParams; Body: JoinCampaignBody }>(
    '/:id/join',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = joinCampaignSchema.parse(request.body);
      const result = await campaignsService.joinCampaign(
        userId,
        id,
        body.inviteCode,
      );
      return reply.status(201).send(result);
    },
  );

  // ── GET /campaigns/:id/players ─────────────────────────────────────────────
  app.get<{ Params: CampaignParams }>(
    '/:id/players',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const result = await campaignsService.getCampaignPlayers(userId, id);
      return reply.send(result);
    },
  );

  // ── DELETE /campaigns/:id/players/:userId ──────────────────────────────────
  app.delete<{ Params: PlayerParams }>(
    '/:id/players/:userId',
    async (request, reply) => {
      const requesterId = request.user.sub;
      const { id, userId: targetUserId } = request.params;
      await campaignsService.removePlayer(requesterId, id, targetUserId);
      return reply.status(204).send();
    },
  );

  // ── POST /campaigns/:id/transfer-dm ────────────────────────────────────────
  // Transfer DM ownership to another campaign member. DM only.
  app.post<{ Params: CampaignParams; Body: TransferDmBody }>(
    '/:id/transfer-dm',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = transferDmSchema.parse(request.body);
      const result = await campaignsService.transferDm(userId, id, body);
      return reply.send(result);
    },
  );

  // ── POST /campaigns/:id/active-map ─────────────────────────────────────────
  // Set or clear the active map for the campaign session. DM only.
  // Also emits map:change via Socket.io so connected session clients update.
  app.post<{ Params: CampaignParams; Body: SetActiveMapBody }>(
    '/:id/active-map',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = setActiveMapSchema.parse(request.body);
      const result = await campaignsService.setActiveMap(userId, id, body);

      // Broadcast map:change to all campaign room members so session clients
      // update their activeMapId state in real-time (same as socket path).
      try {
        const io = getIO();
        const sockets = await io.in(campaignRoom(id)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[campaigns.routes] HTTP POST active-map → broadcast map:change', { campaignId: id, newMapId: body.mapId, recipientCount: sockets.length, recipientSocketIds: sockets.map(s => s.id) });
        }
        io.to(campaignRoom(id)).emit(WS_EVENTS.MAP_CHANGE, {
          campaignId: id,
          mapId: body.mapId,
        });
      } catch {
        // Socket.io may not be initialised in test environments — ignore.
      }

      return reply.send(result);
    },
  );

  // ── PATCH /campaigns/:id/players/me/character ──────────────────────────────
  // Assign (or clear) the current user's character for this campaign. Any member.
  // Phase-4: after persisting, fetches the full player list (with characterName)
  // and broadcasts campaign:players_update so lobby clients update in real-time
  // without an HTTP invalidation round-trip.
  app.patch<{ Params: CampaignParams; Body: AssignCharacterBody }>(
    '/:id/players/me/character',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = assignCharacterSchema.parse(request.body);
      const result = await campaignsService.assignCharacter(userId, id, body);

      // Broadcast updated player list (with characterName) to lobby clients.
      try {
        const io = getIO();
        const { players } = await campaignsService.getCampaignPlayers(userId, id);
        const sockets = await io.in(campaignRoom(id)).fetchSockets();
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[campaigns.routes] HTTP PATCH assign-character → broadcast players_update', { campaignId: id, playerCount: players.length, recipientCount: sockets.length, recipientSocketIds: sockets.map(s => s.id) });
        }
        io.to(campaignRoom(id)).emit(WS_EVENTS.CAMPAIGN_PLAYERS_UPDATE, {
          campaignId: id,
          players,
        });
      } catch {
        // Socket.io may not be initialised in test environments — ignore.
      }

      return reply.send(result);
    },
  );
}
