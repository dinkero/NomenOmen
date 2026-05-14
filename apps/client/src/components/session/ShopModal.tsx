// ---------------------------------------------------------------------------
// ShopModal — Player-facing item shop UI — Milestone 5
//
// Medieval market aesthetic: dark wood tones, gold accents, warm lighting.
// Shows items with rich stat-block style matching the campaign lobby.
// Respects per-player visibility set by the DM.
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react';
import type { ShopStockItem } from '@nomenomen/shared';
import { useShop, useBuyItem } from '../../hooks/useShop';
import { useAuthStore } from '../../stores/authStore';
import { ItemStatBlock } from '../content/ItemStatBlock';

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

const TYPE_MAP: Record<string, string> = {
  A: 'Ammunition', AF: 'Ammunition (Firearm)', AT: "Artisan's Tools",
  G: 'Adventuring Gear', GS: 'Gaming Set',
  HA: 'Heavy Armor', INS: 'Instrument', LA: 'Light Armor',
  M: 'Melee Weapon', MA: 'Medium Armor', MNT: 'Mount/Vehicle',
  P: 'Potion', R: 'Ranged Weapon', RD: 'Rod', RG: 'Ring',
  S: 'Shield', SC: 'Scroll', SCF: 'Spellcasting Focus', T: 'Tools',
  WD: 'Wand', '$': 'Treasure', OTH: 'Other',
};

const RARITY_COLORS: Record<string, string> = {
  common: '#808080',
  uncommon: '#1a8b2e',
  rare: '#4040ee',
  'very rare': '#9810c0',
  legendary: '#ff8c00',
  artifact: '#be8972',
};

function expandType(t: string): string {
  return TYPE_MAP[t] ?? t.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function GoldCoin({ amount }: { amount: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
      <span className="text-xs">🪙</span>
      {amount} gp
    </span>
  );
}

// ── Stock card ─────────────────────────────────────────────────────────────

function StockCard({
  item,
  index,
  onBuy,
  onViewDetail,
  isBuying,
  canAfford,
}: {
  item: ShopStockItem;
  index: number;
  onBuy: (index: number) => void;
  onViewDetail: (index: number) => void;
  isBuying: boolean;
  canAfford: boolean;
}) {
  const outOfStock = item.quantity !== null && item.quantity <= 0;
  const name = item.customName ?? 'Unknown Item';
  const effectivePrice = item.priceOverride ?? item.price;
  const isContentItem = !!item.contentData;

  // Content item metadata
  const rarity = isContentItem && item.contentData?.rarity
    ? String(item.contentData.rarity).toLowerCase()
    : '';
  const rc = RARITY_COLORS[rarity] ?? '#808080';
  const typeAbbr = isContentItem && item.contentData?.type ? String(item.contentData.type) : '';
  const typeIcon = typeAbbr === 'M' || typeAbbr === 'R' ? '⚔' : typeAbbr === 'HA' || typeAbbr === 'MA' || typeAbbr === 'LA' || typeAbbr === 'S' ? '🛡' : typeAbbr === 'P' ? '🧪' : typeAbbr === 'SC' ? '📜' : typeAbbr === 'RG' ? '💍' : typeAbbr === 'WD' ? '✨' : typeAbbr === 'RD' ? '🔮' : '◆';

  return (
    <div
      className={[
        'relative flex flex-col gap-2 rounded-lg border p-3 transition-all',
        outOfStock
          ? 'border-amber-900/20 opacity-50'
          : 'border-amber-900/30 bg-amber-950/20 hover:border-amber-500/40',
      ].join(' ')}
    >
      {/* Quantity badge */}
      {item.quantity !== null && (
        <span
          className={[
            'absolute right-2 top-2 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
            outOfStock
              ? 'bg-red-500/20 text-red-400'
              : 'bg-amber-900/30 text-amber-400/70',
          ].join(' ')}
        >
          {outOfStock ? 'Sold out' : `×${item.quantity}`}
        </span>
      )}

      {/* Item header with icon */}
      <div className="flex items-start gap-2 pr-14">
        {isContentItem && (
          <span
            style={{
              width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: `${rc}18`, border: `1.5px solid ${rc}50`,
              fontSize: '0.72rem',
            }}
          >
            {typeIcon}
          </span>
        )}
        <div className="flex-1 min-w-0">
          <button
            onClick={() => onViewDetail(index)}
            className="text-left text-sm font-semibold text-amber-100 hover:text-amber-300 transition-colors truncate block w-full"
          >
            {name}
          </button>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            {isContentItem && typeAbbr && (
              <span className="text-[10px] text-amber-400/50">
                {expandType(typeAbbr)}
              </span>
            )}
            {rarity && rarity !== 'none' && (
              <span className="text-[10px] font-medium" style={{ color: rc }}>
                {rarity}
              </span>
            )}
            {item.contentSource && (
              <span className="text-[10px] bg-amber-900/30 text-amber-400/50 rounded px-1 py-0.5">
                {item.contentSource}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Description (truncated) */}
      {item.description && !isContentItem && (
        <p className="text-xs leading-relaxed text-amber-300/60 line-clamp-2">{item.description}</p>
      )}

      {/* Content item — show key properties */}
      {isContentItem && item.contentData && (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-amber-300/60">
          {typeof item.contentData.damage === 'string' && (
            <span>Dmg: {item.contentData.damage}</span>
          )}
          {item.contentData.ac != null && (
            <span>AC: {String(item.contentData.ac)}</span>
          )}
          {item.contentData.weight != null && (
            <span>{String(item.contentData.weight)} lb.</span>
          )}
          {item.contentData.requiresAttunement === true && (
            <span className="text-blue-300/60">Attunement</span>
          )}
        </div>
      )}

      {/* Footer: price + buy */}
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <GoldCoin amount={effectivePrice} />
        <button
          onClick={() => onBuy(index)}
          disabled={outOfStock || isBuying || !canAfford}
          className={[
            'rounded px-3 py-1 text-xs font-medium transition-all',
            outOfStock || !canAfford
              ? 'cursor-not-allowed text-amber-400/30 opacity-50'
              : isBuying
                ? 'cursor-wait opacity-60 text-amber-400'
                : 'bg-amber-600/20 text-amber-300 hover:bg-amber-600/30',
          ].join(' ')}
        >
          {isBuying ? '…' : outOfStock ? 'Sold out' : !canAfford ? "Can't afford" : 'Buy'}
        </button>
      </div>
    </div>
  );
}

// ── Item detail overlay ────────────────────────────────────────────────────

function ItemDetailOverlay({
  item,
  onClose,
}: {
  item: ShopStockItem;
  onClose: () => void;
}) {
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto bg-[#1a1108] p-4">
      <div className="flex items-center gap-2 mb-3">
        <button
          onClick={onClose}
          className="rounded p-1 text-amber-400/60 hover:text-amber-300"
        >
          ←
        </button>
        <h3 className="flex-1 text-sm font-bold text-amber-100 truncate">
          {item.customName ?? 'Item Details'}
        </h3>
      </div>

      {item.contentData ? (
        <div style={{ background: '#fdf1dc', borderRadius: 8, overflow: 'hidden' }}>
          <ItemStatBlock data={item.contentData} name={item.customName ?? 'Item'} />
        </div>
      ) : (
        <div className="rounded-lg border border-amber-900/30 bg-amber-950/20 p-4">
          <h4 className="text-sm font-semibold text-amber-100 mb-2">
            {item.customName ?? 'Custom Item'}
          </h4>
          {item.description && (
            <p className="text-xs text-amber-300/60 whitespace-pre-line">
              {item.description}
            </p>
          )}
          <div className="mt-3">
            <GoldCoin amount={item.priceOverride ?? item.price} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function ShopModal({ campaignId, characterId, currentGold = 0, onClose }: ShopModalProps) {
  const shopQuery = useShop(campaignId);
  const buyMutation = useBuyItem(campaignId);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [confirming, setConfirming] = useState<{ index: number; item: ShopStockItem } | null>(null);
  const [lastPurchase, setLastPurchase] = useState<{ name: string; cost: number } | null>(null);
  const [detailItem, setDetailItem] = useState<ShopStockItem | null>(null);

  const shop = shopQuery.data;

  // Filter stock to only show items the current player is allowed to see
  const visibleStock = useMemo(() => {
    if (!shop) return [];
    return shop.stock
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        // If no allowedPlayerIds set, or empty, all players can see
        if (!item.allowedPlayerIds || item.allowedPlayerIds.length === 0) return true;
        // Otherwise only show to allowed players
        return currentUserId ? item.allowedPlayerIds.includes(currentUserId) : false;
      });
  }, [shop, currentUserId]);

  const handleBuyClick = (originalIndex: number) => {
    if (!shop) return;
    const item = shop.stock[originalIndex];
    if (!item) return;
    setConfirming({ index: originalIndex, item });
  };

  const handleConfirmBuy = () => {
    if (!confirming || !characterId || !shop) return;
    const effectivePrice = confirming.item.priceOverride ?? confirming.item.price;
    buyMutation.mutate(
      { shopId: shop.id, itemIndex: confirming.index, characterId },
      {
        onSuccess: (result) => {
          setLastPurchase({ name: result.itemName, cost: effectivePrice });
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
          <div className="relative flex-1 overflow-y-auto p-4">
            {/* Detail overlay */}
            {detailItem && (
              <ItemDetailOverlay
                item={detailItem}
                onClose={() => setDetailItem(null)}
              />
            )}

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
            ) : visibleStock.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <span className="text-4xl">📦</span>
                <p className="text-sm font-medium text-amber-300">Empty shelves</p>
                <p className="text-xs text-amber-400/60">No items are currently available for you.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {visibleStock.map(({ item, originalIndex }) => (
                  <StockCard
                    key={originalIndex}
                    item={item}
                    index={originalIndex}
                    onBuy={handleBuyClick}
                    onViewDetail={(idx) => setDetailItem(shop.stock[idx] ?? null)}
                    isBuying={buyMutation.isPending}
                    canAfford={currentGold >= (item.priceOverride ?? item.price)}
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
          <div className="fixed inset-0 z-[60] bg-black/50" />
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div className="rounded-xl border border-amber-900/40 bg-[#1a1108] p-6 shadow-2xl">
              <h3 className="mb-1 text-base font-bold text-amber-100">Confirm Purchase</h3>
              <p className="mb-4 text-sm text-amber-300/80">
                Buy <strong>{confirming.item.customName ?? 'item'}</strong> for{' '}
                <GoldCoin amount={confirming.item.priceOverride ?? confirming.item.price} />?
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
