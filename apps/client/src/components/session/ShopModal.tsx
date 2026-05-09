// ---------------------------------------------------------------------------
// ShopModal — Player-facing item shop UI — Milestone 5
//
// Medieval market aesthetic: dark wood tones, gold accents, warm lighting.
// Shows items with name, description, price in GP. Buy with confirmation.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { ShopState, ShopStockItem } from '@nomenomen/shared';
import { useShop, useBuyItem } from '../../hooks/useShop';

// ── Props ──────────────────────────────────────────────────────────────────

export interface ShopModalProps {
  campaignId: string;
  /** The character that is shopping (for gold deduction). */
  characterId?: string;
  /** Player's current gold (shown in the modal header). */
  currentGold?: number;
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function GoldCoin({ amount }: { amount: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
      <span className="text-xs">🪙</span>
      {amount} gp
    </span>
  );
}

function StockCard({
  item,
  index,
  onBuy,
  isBuying,
  canAfford,
}: {
  item: ShopStockItem;
  index: number;
  onBuy: (index: number) => void;
  isBuying: boolean;
  canAfford: boolean;
}) {
  const outOfStock = item.quantity !== null && item.quantity <= 0;
  const name = item.customName ?? 'Unknown Item';

  return (
    <div
      className={[
        'relative flex flex-col gap-2 rounded-lg border p-3 transition-all',
        outOfStock
          ? 'border-[var(--color-border)] opacity-50'
          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-amber-500/40',
      ].join(' ')}
    >
      {/* Quantity badge */}
      {item.quantity !== null && (
        <span
          className={[
            'absolute right-2 top-2 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
            outOfStock
              ? 'bg-red-500/20 text-red-400'
              : 'bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]',
          ].join(' ')}
        >
          {outOfStock ? 'Sold out' : `×${item.quantity}`}
        </span>
      )}

      {/* Name */}
      <p className="pr-14 text-sm font-semibold text-[var(--color-text)]">{name}</p>

      {/* Description */}
      {item.description && (
        <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">{item.description}</p>
      )}

      {/* Footer: price + buy */}
      <div className="mt-auto flex items-center justify-between gap-2">
        <GoldCoin amount={item.price} />
        <button
          onClick={() => onBuy(index)}
          disabled={outOfStock || isBuying || !canAfford}
          className={[
            'rounded px-3 py-1 text-xs font-medium transition-all',
            outOfStock || !canAfford
              ? 'cursor-not-allowed text-[var(--color-text-muted)] opacity-50'
              : isBuying
                ? 'cursor-wait opacity-60 text-amber-400'
                : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20',
          ].join(' ')}
        >
          {isBuying ? '…' : outOfStock ? 'Sold out' : !canAfford ? 'Can\'t afford' : 'Buy'}
        </button>
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function ShopModal({ campaignId, characterId, currentGold = 0, onClose }: ShopModalProps) {
  const shopQuery = useShop(campaignId);
  const buyMutation = useBuyItem(campaignId);
  const [confirming, setConfirming] = useState<{ index: number; item: ShopStockItem } | null>(null);
  const [lastPurchase, setLastPurchase] = useState<{ name: string; cost: number } | null>(null);

  const shop = shopQuery.data;

  const handleBuyClick = (index: number) => {
    if (!shop) return;
    const item = shop.stock[index];
    if (!item) return;
    setConfirming({ index, item });
  };

  const handleConfirmBuy = () => {
    if (!confirming || !characterId || !shop) return;
    buyMutation.mutate(
      { shopId: shop.id, itemIndex: confirming.index, characterId },
      {
        onSuccess: (result) => {
          setLastPurchase({ name: result.itemName, cost: result.goldSpent });
          setConfirming(null);
          setTimeout(() => setLastPurchase(null), 4000);
        },
        onError: () => {
          setConfirming(null);
        },
      },
    );
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="relative flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-amber-900/40 bg-[#1a1108] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── Header ───────────────────────────────────────────────────── */}
          <div className="flex items-center gap-3 border-b border-amber-900/30 bg-amber-900/10 px-5 py-4">
            <span className="text-2xl">🏪</span>
            <div className="flex-1">
              <h2 className="text-base font-bold text-amber-100">
                {shop?.name ?? 'General Store'}
              </h2>
              <p className="text-xs text-amber-400/70">
                {shop?.isOpen ? 'Open for business' : 'Currently closed'}
              </p>
            </div>

            {/* Player gold */}
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-700/30 bg-amber-900/20 px-3 py-1.5">
              <span className="text-sm">🪙</span>
              <span className="text-sm font-semibold text-amber-300">{currentGold} gp</span>
            </div>

            <button
              onClick={onClose}
              className="ml-1 rounded p-1.5 text-amber-400/60 transition hover:text-amber-300"
            >
              ✕
            </button>
          </div>

          {/* ── Body ─────────────────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto p-4">
            {shopQuery.isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-800 border-t-amber-400" />
              </div>
            ) : !shop?.isOpen ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <span className="text-4xl">🔒</span>
                <p className="text-sm font-medium text-amber-300">The shop is closed</p>
                <p className="text-xs text-amber-400/60">
                  The Dungeon Master has not opened the shop yet.
                </p>
              </div>
            ) : shop.stock.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <span className="text-4xl">📦</span>
                <p className="text-sm font-medium text-amber-300">Empty shelves</p>
                <p className="text-xs text-amber-400/60">No items are currently for sale.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {shop.stock.map((item, i) => (
                  <StockCard
                    key={i}
                    item={item}
                    index={i}
                    onBuy={handleBuyClick}
                    isBuying={buyMutation.isPending}
                    canAfford={currentGold >= item.price}
                  />
                ))}
              </div>
            )}

            {/* Success toast */}
            {lastPurchase && (
              <div className="mt-3 rounded-lg border border-emerald-700/40 bg-emerald-900/20 px-4 py-2.5 text-sm text-emerald-300">
                ✓ Purchased <strong>{lastPurchase.name}</strong> for {lastPurchase.cost} gp
              </div>
            )}

            {/* Error from buy */}
            {buyMutation.isError && (
              <div className="mt-3 rounded-lg border border-red-700/40 bg-red-900/20 px-4 py-2.5 text-xs text-red-400">
                {buyMutation.error instanceof Error
                  ? buyMutation.error.message
                  : 'Purchase failed.'}
              </div>
            )}
          </div>

          {/* ── Footer ───────────────────────────────────────────────────── */}
          {!characterId && (
            <div className="border-t border-amber-900/30 bg-amber-900/10 px-5 py-3">
              <p className="text-xs text-amber-400/60">
                Assign a character to your campaign slot to purchase items.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation dialog */}
      {confirming && (
        <>
          <div className="fixed inset-0 z-60 bg-black/50" />
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
            <div className="rounded-xl border border-amber-900/40 bg-[#1a1108] p-6 shadow-2xl">
              <h3 className="mb-1 text-base font-bold text-amber-100">Confirm Purchase</h3>
              <p className="mb-4 text-sm text-amber-300/80">
                Buy <strong>{confirming.item.customName ?? 'item'}</strong> for{' '}
                <GoldCoin amount={confirming.item.price} />?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={handleConfirmBuy}
                  disabled={buyMutation.isPending}
                  className="flex-1 rounded-lg bg-amber-600/20 px-4 py-2 text-sm font-medium text-amber-300 transition hover:bg-amber-600/30"
                >
                  {buyMutation.isPending ? 'Processing…' : 'Buy'}
                </button>
                <button
                  onClick={() => setConfirming(null)}
                  className="flex-1 rounded-lg border border-amber-900/40 px-4 py-2 text-sm text-amber-400/70 transition hover:border-amber-700/40"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
