// ---------------------------------------------------------------------------
// Shop Service — API calls for the item shop — Milestone 5
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type { ShopState, ShopStockItem } from '@nomenomen/shared';

export interface BuyItemInput {
  shopId: string;
  itemIndex: number;
  characterId: string;
}

export interface BuyItemResult {
  itemName: string;
  goldSpent: number;
  remainingGold: number;
}

export function getShop(campaignId: string): Promise<ShopState> {
  return apiFetch<ShopState>(`/campaigns/${campaignId}/shop`);
}

export function updateShop(
  campaignId: string,
  input: { name?: string; stock?: ShopStockItem[] },
): Promise<ShopState> {
  return apiFetch<ShopState>(`/campaigns/${campaignId}/shop`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function openShop(campaignId: string, open: boolean): Promise<ShopState> {
  return apiFetch<ShopState>(`/campaigns/${campaignId}/shop/open`, {
    method: 'POST',
    body: JSON.stringify({ open }),
  });
}

export function addContentItems(
  campaignId: string,
  contentIds: string[],
): Promise<ShopState> {
  return apiFetch<ShopState>(`/campaigns/${campaignId}/shop/add-content`, {
    method: 'POST',
    body: JSON.stringify({ contentIds }),
  });
}

export function buyItem(campaignId: string, input: BuyItemInput): Promise<BuyItemResult> {
  return apiFetch<BuyItemResult>(`/campaigns/${campaignId}/shop/buy`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
