// ---------------------------------------------------------------------------
// useShop — TanStack Query hooks for the item shop — Milestone 5
// ---------------------------------------------------------------------------

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as shopService from '../services/shop.service';
import { useSessionStore } from '../stores/sessionStore';
import type { ShopStockItem } from '@nomenomen/shared';

export function useShop(campaignId: string) {
  const shopSyncVersion = useSessionStore((s) => s.shopSyncVersion);
  return useQuery({
    queryKey: ['shop', campaignId, shopSyncVersion],
    queryFn: () => shopService.getShop(campaignId),
    enabled: !!campaignId,
  });
}

export function useUpdateShop(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; stock?: ShopStockItem[] }) =>
      shopService.updateShop(campaignId, input),
    onSuccess: (data) => {
      queryClient.setQueryData(['shop', campaignId], data);
    },
  });
}

export function useOpenShop(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (open: boolean) => shopService.openShop(campaignId, open),
    onSuccess: (data) => {
      queryClient.setQueryData(['shop', campaignId], data);
    },
  });
}

export function useAddContentItems(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (contentIds: string[]) => shopService.addContentItems(campaignId, contentIds),
    onSuccess: (data) => {
      queryClient.setQueryData(['shop', campaignId], data);
    },
  });
}

export function useBuyItem(campaignId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: shopService.BuyItemInput) => shopService.buyItem(campaignId, input),
    onSuccess: () => {
      // Invalidate shop (quantity may have changed) and character data
      queryClient.invalidateQueries({ queryKey: ['shop', campaignId] });
      queryClient.invalidateQueries({ queryKey: ['characters'] });
    },
  });
}
