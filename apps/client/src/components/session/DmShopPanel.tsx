// ---------------------------------------------------------------------------
// DmShopPanel — DM shop management panel — Milestone 5
//
// Allows the DM to open/close the shop, manage stock, and set prices.
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import type { ShopStockItem } from '@nomenomen/shared';
import { useShop, useUpdateShop, useOpenShop } from '../../hooks/useShop';

export interface DmShopPanelProps {
  campaignId: string;
  onClose: () => void;
}

const EMPTY_ITEM: ShopStockItem = {
  customName: '',
  price: 10,
  quantity: null,
  description: '',
};

function StockItemRow({
  item,
  index,
  onChange,
  onRemove,
}: {
  item: ShopStockItem;
  index: number;
  onChange: (index: number, updated: ShopStockItem) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 space-y-2">
          <input
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-amber-500/50 focus:outline-none"
            placeholder="Item name"
            value={item.customName ?? ''}
            onChange={(e) => onChange(index, { ...item, customName: e.target.value })}
          />
          <input
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-amber-500/50 focus:outline-none"
            placeholder="Description (optional)"
            value={item.description ?? ''}
            onChange={(e) => onChange(index, { ...item, description: e.target.value })}
          />
        </div>
        <button
          onClick={() => onRemove(index)}
          className="mt-0.5 rounded p-1 text-[var(--color-text-muted)] hover:text-red-400"
          title="Remove item"
        >
          ✕
        </button>
      </div>
      <div className="flex gap-2">
        <div className="flex flex-1 items-center gap-1.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">Price (gp)</span>
          <input
            type="number"
            min="0"
            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
            value={item.price}
            onChange={(e) => onChange(index, { ...item, price: Math.max(0, parseInt(e.target.value) || 0) })}
          />
        </div>
        <div className="flex flex-1 items-center gap-1.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">Qty</span>
          <input
            type="number"
            min="0"
            placeholder="∞"
            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
            value={item.quantity ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onChange(index, { ...item, quantity: v === '' ? null : Math.max(0, parseInt(v) || 0) });
            }}
          />
          <span className="text-[10px] text-[var(--color-text-muted)]">(blank = unlimited)</span>
        </div>
      </div>
    </div>
  );
}

export function DmShopPanel({ campaignId, onClose }: DmShopPanelProps) {
  const shopQuery = useShop(campaignId);
  const updateShopMutation = useUpdateShop(campaignId);
  const openShopMutation = useOpenShop(campaignId);

  const shop = shopQuery.data;
  const [shopName, setShopName] = useState(shop?.name ?? 'General Store');
  const [stock, setStock] = useState<ShopStockItem[]>(shop?.stock ?? []);
  const [isDirty, setIsDirty] = useState(false);

  // Sync state from server when shop loads
  useEffect(() => {
    if (shop) {
      setShopName(shop.name);
      setStock(shop.stock);
    }
  }, [shop?.id]);

  const handleItemChange = (index: number, updated: ShopStockItem) => {
    setStock((prev) => prev.map((s, i) => (i === index ? updated : s)));
    setIsDirty(true);
  };

  const handleRemoveItem = (index: number) => {
    setStock((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const handleAddItem = () => {
    setStock((prev) => [...prev, { ...EMPTY_ITEM }]);
    setIsDirty(true);
  };

  const handleSave = () => {
    updateShopMutation.mutate({ name: shopName, stock }, {
      onSuccess: () => setIsDirty(false),
    });
  };

  const handleToggleOpen = () => {
    if (!shop) return;
    openShopMutation.mutate(!shop.isOpen);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-xl">
          🏪
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-semibold text-[var(--color-text)]">Shop Manager</h2>
          <p className="text-xs text-[var(--color-text-muted)]">Manage your campaign shop</p>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ✕
        </button>
      </div>

      {shopQuery.isLoading ? (
        <div className="flex items-center justify-center py-8">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-amber-400" />
        </div>
      ) : (
        <>
          {/* Open / Close toggle */}
          <div className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div>
              <p className="text-sm font-medium text-[var(--color-text)]">
                Shop is{' '}
                <span className={shop?.isOpen ? 'text-emerald-400' : 'text-[var(--color-text-muted)]'}>
                  {shop?.isOpen ? 'open' : 'closed'}
                </span>
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                Players {shop?.isOpen ? 'can' : 'cannot'} currently browse and buy items.
              </p>
            </div>
            <button
              onClick={handleToggleOpen}
              disabled={openShopMutation.isPending}
              className={[
                'rounded-lg px-4 py-2 text-sm font-medium transition-all',
                shop?.isOpen
                  ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                  : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20',
              ].join(' ')}
            >
              {openShopMutation.isPending ? '…' : shop?.isOpen ? 'Close shop' : 'Open shop'}
            </button>
          </div>

          {/* Shop name */}
          <div>
            <label className="mb-1 block text-xs text-[var(--color-text-muted)]">Shop name</label>
            <input
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
              value={shopName}
              onChange={(e) => { setShopName(e.target.value); setIsDirty(true); }}
            />
          </div>

          {/* Stock list */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs text-[var(--color-text-muted)]">
                Stock ({stock.length} items)
              </label>
              <button
                onClick={handleAddItem}
                className="rounded px-2 py-1 text-xs text-amber-400 hover:bg-amber-500/10"
              >
                + Add item
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {stock.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--color-text-muted)]">
                  No items yet. Click "Add item" to start building your shop.
                </p>
              ) : (
                stock.map((item, i) => (
                  <StockItemRow
                    key={i}
                    item={item}
                    index={i}
                    onChange={handleItemChange}
                    onRemove={handleRemoveItem}
                  />
                ))
              )}
            </div>
          </div>

          {/* Save button */}
          {isDirty && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleSave}
                disabled={updateShopMutation.isPending}
                className="flex-1 rounded-lg bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-400 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                {updateShopMutation.isPending ? 'Saving…' : 'Save changes'}
              </button>
              <button
                onClick={() => {
                  setShopName(shop?.name ?? 'General Store');
                  setStock(shop?.stock ?? []);
                  setIsDirty(false);
                }}
                className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                Cancel
              </button>
            </div>
          )}

          {updateShopMutation.isSuccess && !isDirty && (
            <p className="text-center text-xs text-emerald-400">✓ Saved and synced to players</p>
          )}
        </>
      )}
    </div>
  );
}
