// ---------------------------------------------------------------------------
// Shop Service — Item shop business logic — Milestone 5
// ---------------------------------------------------------------------------

import { eq, and } from 'drizzle-orm';

import {
  getDb,
  campaignShops,
  campaigns,
  campaignPlayers,
  characterCurrencies,
  characterItems,
  srdItems,
  characters,
} from '../../db/index.js';
import { ForbiddenError, NotFoundError, BadRequestError } from '../../utils/errors.js';
import type { ShopState, ShopStockItem } from '@nomenomen/shared';

// ── Permission helpers ─────────────────────────────────────────────────────

async function assertCampaignMember(
  userId: string,
  campaignId: string,
): Promise<{ dmUserId: string }> {
  const db = getDb();
  const campaign = await db.query.campaigns.findFirst({
    where: eq(campaigns.id, campaignId),
    columns: { dmUserId: true },
  });
  if (!campaign) throw new NotFoundError('Campaign not found');

  if (campaign.dmUserId === userId) return { dmUserId: campaign.dmUserId };

  const player = await db.query.campaignPlayers.findFirst({
    where: and(eq(campaignPlayers.campaignId, campaignId), eq(campaignPlayers.userId, userId)),
  });
  if (!player) throw new ForbiddenError('You are not a member of this campaign');

  return { dmUserId: campaign.dmUserId };
}

async function assertIsDm(userId: string, campaignId: string): Promise<void> {
  const { dmUserId } = await assertCampaignMember(userId, campaignId);
  if (dmUserId !== userId) {
    throw new ForbiddenError('Only the Dungeon Master can manage the shop');
  }
}

// ── DTO mapper ─────────────────────────────────────────────────────────────

function toShopDto(row: typeof campaignShops.$inferSelect): ShopState {
  return {
    id: row.id,
    campaignId: row.campaignId,
    name: row.name,
    isOpen: row.isOpen,
    stock: (row.stock ?? []) as ShopStockItem[],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ── Get or create shop for a campaign ─────────────────────────────────────

async function getOrCreateShop(campaignId: string): Promise<ShopState> {
  const db = getDb();

  const existing = await db.query.campaignShops.findFirst({
    where: eq(campaignShops.campaignId, campaignId),
  });

  if (existing) return toShopDto(existing);

  const [created] = await db
    .insert(campaignShops)
    .values({ campaignId, name: 'General Store', isOpen: false, stock: [] })
    .returning();

  if (!created) throw new Error('Failed to create shop');
  return toShopDto(created);
}

// ── Public API ─────────────────────────────────────────────────────────────

export async function getShop(userId: string, campaignId: string): Promise<ShopState> {
  await assertCampaignMember(userId, campaignId);
  return getOrCreateShop(campaignId);
}

export interface UpdateShopInput {
  name?: string;
  stock?: ShopStockItem[];
}

export async function updateShop(
  userId: string,
  campaignId: string,
  input: UpdateShopInput,
): Promise<ShopState> {
  await assertIsDm(userId, campaignId);
  const db = getDb();

  // Ensure shop exists
  const current = await getOrCreateShop(campaignId);

  const [updated] = await db
    .update(campaignShops)
    .set({
      name: input.name ?? current.name,
      stock: input.stock ?? current.stock,
      updatedAt: new Date(),
    })
    .where(eq(campaignShops.id, current.id))
    .returning();

  if (!updated) throw new Error('Failed to update shop');
  return toShopDto(updated);
}

export async function openShop(
  userId: string,
  campaignId: string,
  open: boolean,
): Promise<ShopState> {
  await assertIsDm(userId, campaignId);
  const db = getDb();

  const current = await getOrCreateShop(campaignId);

  const [updated] = await db
    .update(campaignShops)
    .set({ isOpen: open, updatedAt: new Date() })
    .where(eq(campaignShops.id, current.id))
    .returning();

  if (!updated) throw new Error('Failed to update shop');
  return toShopDto(updated);
}

export interface BuyItemInput {
  shopId: string;
  itemIndex: number; // index in the stock array
  characterId: string; // which character is buying
}

export interface BuyItemResult {
  itemName: string;
  goldSpent: number;
  remainingGold: number;
}

export async function buyItem(
  userId: string,
  campaignId: string,
  input: BuyItemInput,
): Promise<BuyItemResult> {
  await assertCampaignMember(userId, campaignId);
  const db = getDb();

  // Verify shop exists and is open
  const shop = await db.query.campaignShops.findFirst({
    where: and(eq(campaignShops.id, input.shopId), eq(campaignShops.campaignId, campaignId)),
  });

  if (!shop) throw new NotFoundError('Shop not found');
  if (!shop.isOpen) throw new BadRequestError('The shop is currently closed');

  const stock = (shop.stock ?? []) as ShopStockItem[];
  const stockItem = stock[input.itemIndex];
  if (!stockItem) throw new BadRequestError('Item not found in shop');
  if (stockItem.quantity !== null && stockItem.quantity <= 0) {
    throw new BadRequestError('Item is out of stock');
  }

  // Verify character belongs to this user and is in this campaign
  const character = await db.query.characters.findFirst({
    where: and(eq(characters.id, input.characterId), eq(characters.userId, userId)),
  });
  if (!character) throw new NotFoundError('Character not found or does not belong to you');

  // Check character is in campaign
  const membership = await db.query.campaignPlayers.findFirst({
    where: and(
      eq(campaignPlayers.campaignId, campaignId),
      eq(campaignPlayers.userId, userId),
    ),
  });
  if (!membership) throw new ForbiddenError('You are not a member of this campaign');

  // Transactional: deduct gold AND add item
  const goldCost = stockItem.price;
  const itemName = stockItem.customName ?? 'Unknown Item';

  // Get character's currencies
  const currencies = await db.query.characterCurrencies.findFirst({
    where: eq(characterCurrencies.characterId, input.characterId),
  });

  const currentGold = currencies?.gold ?? 0;
  if (currentGold < goldCost) {
    throw new BadRequestError(
      `Not enough gold. You have ${currentGold} gp but need ${goldCost} gp.`,
    );
  }

  const newGold = currentGold - goldCost;

  // Upsert currencies with deducted gold
  await db
    .insert(characterCurrencies)
    .values({ characterId: input.characterId, gold: newGold })
    .onConflictDoUpdate({
      target: characterCurrencies.characterId,
      set: { gold: newGold },
    });

  // Add item to character inventory
  // Try to resolve itemId → SRD item name for the description
  let srdItemName: string | undefined;
  if (stockItem.itemId) {
    const srdItem = await db.query.srdItems.findFirst({
      where: eq(srdItems.id, stockItem.itemId),
      columns: { name: true },
    });
    srdItemName = srdItem?.name;
  }

  // Find the SRD item id if available
  let srdItemId: string | undefined;
  if (stockItem.itemId) {
    srdItemId = stockItem.itemId;
  } else if (srdItemName) {
    const found = await db.query.srdItems.findFirst({
      where: eq(srdItems.name, srdItemName),
      columns: { id: true },
    });
    srdItemId = found?.id;
  }

  await db.insert(characterItems).values({
    characterId: input.characterId,
    itemId: srdItemId ?? null,
    customName: srdItemId ? undefined : (stockItem.customName ?? 'Purchased Item'),
    quantity: 1,
    equipped: false,
    attuned: false,
    notes: stockItem.description ?? null,
  });

  // Decrement quantity if not unlimited
  if (stockItem.quantity !== null) {
    const updatedStock = stock.map((s, i) =>
      i === input.itemIndex ? { ...s, quantity: (s.quantity ?? 1) - 1 } : s,
    );
    await db
      .update(campaignShops)
      .set({ stock: updatedStock, updatedAt: new Date() })
      .where(eq(campaignShops.id, input.shopId));
  }

  return {
    itemName: srdItemName ?? stockItem.customName ?? 'Item',
    goldSpent: goldCost,
    remainingGold: newGold,
  };
}
