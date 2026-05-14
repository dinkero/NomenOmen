// ---------------------------------------------------------------------------
// Shop Routes — Item shop endpoints — Milestone 5
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import * as shopService from './shop.service.js';
import { getIO } from '../realtime/realtime.server.js';
import { campaignRoom } from '../realtime/realtime.types.js';
import { WS_EVENTS } from '@nomenomen/shared';

interface CampaignParams {
  id: string;
}

const updateShopBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  stock: z
    .array(
      z.object({
        itemId: z.string().uuid().optional(),
        contentId: z.string().uuid().optional(),
        customName: z.string().max(255).optional(),
        price: z.number().int().nonnegative(),
        quantity: z.number().int().nonnegative().nullable(),
        description: z.string().max(2000).optional(),
        contentData: z.record(z.unknown()).optional(),
        contentType: z.string().max(50).optional(),
        contentSource: z.string().max(100).optional(),
        allowedPlayerIds: z.array(z.string().uuid()).nullable().optional(),
        priceOverride: z.number().int().nonnegative().nullable().optional(),
      }),
    )
    .optional(),
});

const openShopBodySchema = z.object({
  open: z.boolean(),
});

const buyItemBodySchema = z.object({
  shopId: z.string().uuid(),
  itemIndex: z.number().int().nonnegative(),
  characterId: z.string().uuid(),
});

const addContentItemsBodySchema = z.object({
  contentIds: z.array(z.string().uuid()).min(1).max(50),
});

type UpdateShopBody = z.infer<typeof updateShopBodySchema>;
type OpenShopBody = z.infer<typeof openShopBodySchema>;
type BuyItemBody = z.infer<typeof buyItemBodySchema>;
type AddContentItemsBody = z.infer<typeof addContentItemsBodySchema>;

export default async function shopRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate);

  /**
   * GET /api/v1/campaigns/:id/shop
   * Get the current shop for the campaign. Any member can view.
   */
  app.get<{ Params: CampaignParams }>('/:id/shop', async (request, reply) => {
    const userId = request.user.sub;
    const { id: campaignId } = request.params;
    const shop = await shopService.getShop(userId, campaignId);
    return reply.send(shop);
  });

  /**
   * PUT /api/v1/campaigns/:id/shop
   * DM updates shop stock / config. Broadcasts SHOP_UPDATED to campaign room.
   */
  app.put<{ Params: CampaignParams; Body: UpdateShopBody }>(
    '/:id/shop',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;
      const body = updateShopBodySchema.parse(request.body);
      const shop = await shopService.updateShop(userId, campaignId, body);

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.SHOP_UPDATED, { campaignId, shop });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.send(shop);
    },
  );

  /**
   * POST /api/v1/campaigns/:id/shop/open
   * DM opens or closes the shop. Body: { open: boolean }
   * Broadcasts SHOP_OPENED or SHOP_CLOSED to campaign room.
   */
  app.post<{ Params: CampaignParams; Body: OpenShopBody }>(
    '/:id/shop/open',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;
      const body = openShopBodySchema.parse(request.body);
      const shop = await shopService.openShop(userId, campaignId, body.open);

      try {
        const io = getIO();
        if (body.open) {
          io.to(campaignRoom(campaignId)).emit(WS_EVENTS.SHOP_OPENED, { campaignId, shop });
        } else {
          io.to(campaignRoom(campaignId)).emit(WS_EVENTS.SHOP_CLOSED, {
            campaignId,
            shopId: shop.id,
          });
        }
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.send(shop);
    },
  );

  /**
   * POST /api/v1/campaigns/:id/shop/add-content
   * DM adds items from the campaign content library to the shop.
   * Body: { contentIds: string[] }
   * Broadcasts SHOP_UPDATED to campaign room.
   */
  app.post<{ Params: CampaignParams; Body: AddContentItemsBody }>(
    '/:id/shop/add-content',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;
      const body = addContentItemsBodySchema.parse(request.body);
      const shop = await shopService.addContentItems(userId, campaignId, body);

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.SHOP_UPDATED, { campaignId, shop });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.send(shop);
    },
  );

  /**
   * POST /api/v1/campaigns/:id/shop/buy
   * Player buys an item. Deducts gold and adds item to inventory atomically.
   * Emits SHOP_PURCHASE_SUCCESS to the buyer's campaign room.
   */
  app.post<{ Params: CampaignParams; Body: BuyItemBody }>(
    '/:id/shop/buy',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;
      const body = buyItemBodySchema.parse(request.body);
      const result = await shopService.buyItem(userId, campaignId, body);

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.SHOP_PURCHASE_SUCCESS, {
          campaignId,
          shopId: body.shopId,
          itemName: result.itemName,
          goldSpent: result.goldSpent,
          buyerUserId: userId,
          characterId: body.characterId,
        });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.status(200).send(result);
    },
  );
}
