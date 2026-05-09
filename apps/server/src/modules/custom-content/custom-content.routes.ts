// ---------------------------------------------------------------------------
// Custom Content Routes — 5etools JSON import — Milestone 5
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import * as customContentService from './custom-content.service.js';
import { getIO } from '../realtime/realtime.server.js';
import { campaignRoom } from '../realtime/realtime.types.js';
import { WS_EVENTS } from '@nomenomen/shared';

const importBodySchema = z.object({
  type: z.enum(['spell', 'monster', 'item', 'class', 'subclass']),
  campaignId: z.string().uuid(),
  data: z.unknown(),
});

type ImportBody = z.infer<typeof importBodySchema>;

export default async function customContentRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', app.authenticate);

  /**
   * POST /api/v1/custom-content/import
   * DM-only. Accepts 5etools JSON and upserts into SRD tables scoped to campaign.
   * After import, broadcasts CUSTOM_CONTENT_SYNCED to the campaign room.
   */
  app.post<{ Body: ImportBody }>('/import', async (request, reply) => {
    const userId = request.user.sub;
    const body = importBodySchema.parse(request.body);

    const result = await customContentService.importCustomContent(userId, {
      type: body.type,
      campaignId: body.campaignId,
      data: body.data,
    });

    // Broadcast to campaign room so all clients refresh their SRD caches
    try {
      const io = getIO();
      io.to(campaignRoom(body.campaignId)).emit(WS_EVENTS.CUSTOM_CONTENT_SYNCED, {
        campaignId: body.campaignId,
        type: body.type,
        count: result.count,
      });
    } catch {
      // Socket.io may not be initialised in test environments — ignore.
    }

    return reply.status(200).send({
      success: true,
      type: result.type,
      count: result.count,
      message: `Successfully imported ${result.count} ${result.type}(s)`,
    });
  });
}
