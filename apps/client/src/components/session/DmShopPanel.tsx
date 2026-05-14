// ---------------------------------------------------------------------------
// DmShopPanel — DM shop management panel — Milestone 5
//
// Allows the DM to:
//   - Open/close the shop
//   - Browse campaign content items and add them to the shop
//   - Set per-player visibility for each item
//   - Override item prices
//   - Manage stock quantity
//   - View items with same stat-block display as campaign lobby
// ---------------------------------------------------------------------------

import { useState, useEffect, useMemo } from 'react';
import type { ShopStockItem, CampaignPlayer } from '@nomenomen/shared';
import { useShop, useUpdateShop, useOpenShop, useAddContentItems } from '../../hooks/useShop';
import { useContentBrowse } from '../../hooks/useContentLibrary';
import { useCampaign } from '../../hooks/useCampaigns';
import { useAuthStore } from '../../stores/authStore';
import { ItemStatBlock } from '../content/ItemStatBlock';

export interface DmShopPanelProps {
  campaignId: string;
  onClose: () => void;
}

// ── Item type helpers (from ItemStatBlock) ──────────────────────────────────

const TYPE_MAP: Record<string, string> = {
  A: 'Ammunition', AF: 'Ammunition (Firearm)', AT: "Artisan's Tools",
  EXP: 'Explosive', G: 'Adventuring Gear', GS: 'Gaming Set',
  HA: 'Heavy Armor', INS: 'Instrument', LA: 'Light Armor',
  M: 'Melee Weapon', MA: 'Medium Armor', MNT: 'Mount/Vehicle',
  P: 'Potion', R: 'Ranged Weapon', RD: 'Rod', RG: 'Ring',
  S: 'Shield', SC: 'Scroll', SCF: 'Spellcasting Focus', T: 'Tools',
  TAH: 'Tack and Harness', TG: 'Trade Good', VEH: 'Vehicle (Land)',
  SHP: 'Vehicle (Water)', WD: 'Wand', '$': 'Treasure', OTH: 'Other',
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

function formatValue(cp: number): string {
  if (cp >= 100) return `${Math.floor(cp / 100)} gp`;
  if (cp >= 10) return `${Math.floor(cp / 10)} sp`;
  return `${cp} cp`;
}

// ── Sub-views ──────────────────────────────────────────────────────────────

type PanelView = 'stock' | 'browse' | 'detail';

// ── Stock item row (existing stock) ────────────────────────────────────────

function StockItemRow({
  item,
  index,
  players,
  onChange,
  onRemove,
  onViewDetail,
}: {
  item: ShopStockItem;
  index: number;
  players: CampaignPlayer[];
  onChange: (index: number, updated: ShopStockItem) => void;
  onRemove: (index: number) => void;
  onViewDetail: (index: number) => void;
}) {
  const [showPlayerSelect, setShowPlayerSelect] = useState(false);
  const effectivePrice = item.priceOverride ?? item.price;
  const rarity = item.contentData?.rarity ? String(item.contentData.rarity).toLowerCase() : '';
  const rc = RARITY_COLORS[rarity] ?? '#808080';
  const typeAbbr = item.contentData?.type ? String(item.contentData.type) : '';
  const typeIcon = typeAbbr === 'M' || typeAbbr === 'R' ? '⚔' : typeAbbr === 'HA' || typeAbbr === 'MA' || typeAbbr === 'LA' || typeAbbr === 'S' ? '🛡' : typeAbbr === 'P' ? '🧪' : typeAbbr === 'SC' ? '📜' : typeAbbr === 'RG' ? '💍' : typeAbbr === 'WD' ? '✨' : typeAbbr === 'RD' ? '🔮' : '◆';
  const isContentItem = !!item.contentData;
  const allowedCount = item.allowedPlayerIds?.length ?? 0;

  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      {/* Header row */}
      <div className="flex items-start gap-2">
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
        <div className="min-w-0 flex-1">
          <button
            onClick={() => onViewDetail(index)}
            className="text-left text-sm font-semibold text-[var(--color-text)] hover:text-amber-400 transition-colors truncate block w-full"
            title="Click to view full details"
          >
            {item.customName ?? 'Unknown Item'}
          </button>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            {isContentItem && typeAbbr && (
              <span className="text-[10px] text-[var(--color-text-muted)]">
                {expandType(typeAbbr)}
              </span>
            )}
            {rarity && rarity !== 'none' && (
              <span className="text-[10px] font-medium" style={{ color: rc }}>
                {rarity}
              </span>
            )}
            {item.contentSource && (
              <span className="text-[10px] bg-[var(--color-surface-alt)] text-[var(--color-text-muted)] rounded px-1 py-0.5">
                {item.contentSource}
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => onRemove(index)}
          className="mt-0.5 rounded p-1 text-[var(--color-text-muted)] hover:text-red-400"
          title="Remove item"
        >
          ✕
        </button>
      </div>

      {/* Price + Quantity row */}
      <div className="mt-2 flex gap-2">
        <div className="flex flex-1 items-center gap-1.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">Price (gp)</span>
          <input
            type="number"
            min="0"
            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
            value={effectivePrice}
            onChange={(e) => {
              const val = Math.max(0, parseInt(e.target.value) || 0);
              onChange(index, { ...item, priceOverride: val });
            }}
          />
          {item.priceOverride != null && item.priceOverride !== item.price && (
            <button
              onClick={() => onChange(index, { ...item, priceOverride: null })}
              className="text-[10px] text-amber-400 hover:text-amber-300"
              title="Reset to original price"
            >
              ↺
            </button>
          )}
        </div>
        <div className="flex flex-1 items-center gap-1.5">
          <span className="text-[10px] text-[var(--color-text-muted)]">Qty</span>
          <input
            type="number"
            min="0"
            placeholder="∞"
            className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-xs text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
            value={item.quantity ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onChange(index, { ...item, quantity: v === '' ? null : Math.max(0, parseInt(v) || 0) });
            }}
          />
        </div>
      </div>

      {/* Player restriction toggle */}
      <div className="mt-2">
        <button
          onClick={() => setShowPlayerSelect(!showPlayerSelect)}
          className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
        >
          <span>{showPlayerSelect ? '▾' : '▸'}</span>
          <span>
            {allowedCount === 0
              ? '🌍 All players can buy'
              : `🔒 ${allowedCount} player${allowedCount !== 1 ? 's' : ''} allowed`}
          </span>
        </button>

        {showPlayerSelect && (
          <div className="mt-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] p-2 space-y-1">
            {players.length === 0 ? (
              <p className="text-[10px] text-[var(--color-text-muted)] italic">No players in campaign</p>
            ) : (
              <>
                <label className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!item.allowedPlayerIds || item.allowedPlayerIds.length === 0}
                    onChange={() => onChange(index, { ...item, allowedPlayerIds: null })}
                    className="accent-amber-500"
                  />
                  All players
                </label>
                <div className="border-t border-[var(--color-border)] my-1" />
                {players.map(p => {
                  const checked = !item.allowedPlayerIds || item.allowedPlayerIds.length === 0 || item.allowedPlayerIds.includes(p.userId);
                  return (
                    <label key={p.userId} className="flex items-center gap-1.5 text-[10px] text-[var(--color-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const current = item.allowedPlayerIds ?? [];
                          if (current.length === 0) {
                            // switching from "all" to specific — include all except this one
                            const allIds = players.map(pl => pl.userId).filter(id => id !== p.userId);
                            onChange(index, { ...item, allowedPlayerIds: allIds });
                          } else if (checked) {
                            // remove this player
                            const next = current.filter(id => id !== p.userId);
                            onChange(index, { ...item, allowedPlayerIds: next.length === 0 ? null : next });
                          } else {
                            // add this player
                            onChange(index, { ...item, allowedPlayerIds: [...current, p.userId] });
                          }
                        }}
                        className="accent-amber-500"
                      />
                      {p.username ?? p.userId.slice(0, 8)}
                      {p.characterName && (
                        <span className="text-[var(--color-text-muted)]">
                          ({p.characterName})
                        </span>
                      )}
                    </label>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Content item browser ───────────────────────────────────────────────────

function ContentItemBrowser({
  campaignId,
  existingContentIds,
  onAdd,
  onBack,
}: {
  campaignId: string;
  existingContentIds: Set<string>;
  onAdd: (contentIds: string[]) => void;
  onBack: () => void;
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const itemsQuery = useContentBrowse(campaignId, 'item', {
    search: search || undefined,
    itemType: typeFilter || undefined,
    rarity: rarityFilter || undefined,
    limit: 50,
  });
  const items = itemsQuery.data?.items ?? [];

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = () => {
    if (selected.size === 0) return;
    onAdd(Array.from(selected));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ←
        </button>
        <h3 className="flex-1 text-sm font-semibold text-[var(--color-text)]">
          Add Items from Content Library
        </h3>
      </div>

      {/* Search + filters */}
      <div className="flex gap-2">
        <input
          type="search"
          placeholder="Search items…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1.5 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-amber-500/50 focus:outline-none"
        />
      </div>
      <div className="flex gap-2">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-[10px] text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
        >
          <option value="">All Types</option>
          {['weapon', 'armor', 'potion', 'scroll', 'wondrous', 'adventuring_gear', 'tool', 'ring', 'rod', 'staff', 'wand'].map(t => (
            <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <select
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}
          className="rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1 text-[10px] text-[var(--color-text)] focus:border-amber-500/50 focus:outline-none"
        >
          <option value="">All Rarities</option>
          {['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'].map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {/* Item list */}
      <div className="max-h-[300px] overflow-y-auto space-y-1">
        {itemsQuery.isLoading ? (
          <div className="flex items-center justify-center py-6">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-amber-400" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--color-text-muted)]">
            {search || typeFilter || rarityFilter
              ? 'No matching items found.'
              : 'No items imported. Import content in the campaign lobby.'}
          </p>
        ) : (
          items.map(item => {
            const isAlreadyInShop = existingContentIds.has(item.id);
            const isSelected = selected.has(item.id);
            const rarity = String(item.resolvedData.rarity ?? 'none').toLowerCase();
            const rc = RARITY_COLORS[rarity] ?? '#808080';
            const typeAbbr = String(item.resolvedData.type ?? 'G');
            const typeIcon = typeAbbr === 'M' || typeAbbr === 'R' ? '⚔' : typeAbbr === 'HA' || typeAbbr === 'MA' || typeAbbr === 'LA' || typeAbbr === 'S' ? '🛡' : typeAbbr === 'P' ? '🧪' : typeAbbr === 'SC' ? '📜' : typeAbbr === 'RG' ? '💍' : typeAbbr === 'WD' ? '✨' : typeAbbr === 'RD' ? '🔮' : '◆';
            const valueCp = typeof item.resolvedData.value === 'number' ? item.resolvedData.value : 0;
            const priceStr = valueCp > 0 ? formatValue(valueCp) : '—';

            return (
              <button
                key={item.id}
                onClick={() => !isAlreadyInShop && toggleSelect(item.id)}
                disabled={isAlreadyInShop}
                className={[
                  'w-full text-left rounded-md border px-3 py-2 transition flex items-center gap-2',
                  isAlreadyInShop
                    ? 'border-[var(--color-border)] opacity-40 cursor-not-allowed'
                    : isSelected
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-amber-500/30',
                ].join(' ')}
              >
                {/* Checkbox */}
                <span className={[
                  'w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-[10px]',
                  isAlreadyInShop
                    ? 'border-[var(--color-border)] bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]'
                    : isSelected
                      ? 'border-amber-500 bg-amber-500/20 text-amber-400'
                      : 'border-[var(--color-border)]',
                ].join(' ')}>
                  {isAlreadyInShop ? '✓' : isSelected ? '✓' : ''}
                </span>

                {/* Icon */}
                <span
                  style={{
                    width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${rc}18`, border: `1px solid ${rc}40`,
                    fontSize: '0.62rem',
                  }}
                >
                  {typeIcon}
                </span>

                {/* Name + meta */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-[var(--color-text)] truncate">{item.name}</p>
                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    {expandType(typeAbbr)} · <span style={{ color: rc }}>{rarity}</span> · {priceStr}
                  </p>
                </div>

                {isAlreadyInShop && (
                  <span className="text-[9px] text-[var(--color-text-muted)] bg-[var(--color-surface-alt)] rounded px-1.5 py-0.5">
                    In shop
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Add selected button */}
      {selected.size > 0 && (
        <button
          onClick={handleAdd}
          className="rounded-lg bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-400 transition hover:bg-amber-500/20"
        >
          Add {selected.size} item{selected.size !== 1 ? 's' : ''} to shop
        </button>
      )}
    </div>
  );
}

// ── Item detail view ───────────────────────────────────────────────────────

function ItemDetailView({
  item,
  onBack,
}: {
  item: ShopStockItem;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ←
        </button>
        <h3 className="flex-1 text-sm font-semibold text-[var(--color-text)] truncate">
          {item.customName ?? 'Item Details'}
        </h3>
      </div>

      {item.contentData ? (
        <div style={{ background: '#fdf1dc', borderRadius: 8, overflow: 'hidden' }}>
          <ItemStatBlock data={item.contentData} name={item.customName ?? 'Item'} />
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h4 className="text-sm font-semibold text-[var(--color-text)] mb-2">
            {item.customName ?? 'Custom Item'}
          </h4>
          {item.description && (
            <p className="text-xs text-[var(--color-text-muted)] whitespace-pre-line">
              {item.description}
            </p>
          )}
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-[var(--color-text-muted)]">
              Price: <span className="font-semibold text-amber-400">{item.priceOverride ?? item.price} gp</span>
            </span>
            <span className="text-xs text-[var(--color-text-muted)]">
              Qty: {item.quantity === null ? '∞' : item.quantity}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function DmShopPanel({ campaignId, onClose }: DmShopPanelProps) {
  const shopQuery = useShop(campaignId);
  const updateShopMutation = useUpdateShop(campaignId);
  const openShopMutation = useOpenShop(campaignId);
  const addContentMutation = useAddContentItems(campaignId);
  const campaignQuery = useCampaign(campaignId);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const shop = shopQuery.data;
  const [shopName, setShopName] = useState(shop?.name ?? 'General Store');
  const [stock, setStock] = useState<ShopStockItem[]>(shop?.stock ?? []);
  const [isDirty, setIsDirty] = useState(false);
  const [view, setView] = useState<PanelView>('stock');
  const [detailIndex, setDetailIndex] = useState<number | null>(null);

  // Get players (excluding the DM)
  const players = useMemo(() => {
    const all = campaignQuery.data?.players ?? [];
    return all.filter(p => p.userId !== currentUserId && p.role !== 'dm');
  }, [campaignQuery.data?.players, currentUserId]);

  // Set of contentIds already in the shop
  const existingContentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of stock) {
      if (item.contentId) ids.add(item.contentId);
    }
    return ids;
  }, [stock]);

  // Sync state from server when shop loads
  useEffect(() => {
    if (shop) {
      setShopName(shop.name);
      setStock(shop.stock);
    }
  }, [shop?.id, shop?.updatedAt]);

  const handleItemChange = (index: number, updated: ShopStockItem) => {
    setStock((prev) => prev.map((s, i) => (i === index ? updated : s)));
    setIsDirty(true);
  };

  const handleRemoveItem = (index: number) => {
    setStock((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const handleAddContentItems = (contentIds: string[]) => {
    addContentMutation.mutate(contentIds, {
      onSuccess: (data) => {
        setStock(data.stock);
        setView('stock');
      },
    });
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

  const handleViewDetail = (index: number) => {
    setDetailIndex(index);
    setView('detail');
  };

  // ── Detail view ──────────────────────────────────────────────────────────
  if (view === 'detail' && detailIndex !== null && stock[detailIndex]) {
    return (
      <ItemDetailView
        item={stock[detailIndex]}
        onBack={() => { setView('stock'); setDetailIndex(null); }}
      />
    );
  }

  // ── Browse view ──────────────────────────────────────────────────────────
  if (view === 'browse') {
    return (
      <ContentItemBrowser
        campaignId={campaignId}
        existingContentIds={existingContentIds}
        onAdd={handleAddContentItems}
        onBack={() => setView('stock')}
      />
    );
  }

  // ── Stock view (default) ─────────────────────────────────────────────────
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
                onClick={() => setView('browse')}
                className="rounded px-2 py-1 text-xs text-amber-400 hover:bg-amber-500/10"
              >
                + Add from library
              </button>
            </div>

            <div className="flex flex-col gap-2 max-h-[350px] overflow-y-auto">
              {stock.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-[var(--color-text-muted)] mb-2">
                    No items yet. Add items from your campaign content library.
                  </p>
                  <button
                    onClick={() => setView('browse')}
                    className="rounded-lg bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-400 transition hover:bg-amber-500/20"
                  >
                    Browse Items
                  </button>
                </div>
              ) : (
                stock.map((item, i) => (
                  <StockItemRow
                    key={`${item.contentId ?? item.itemId ?? i}-${i}`}
                    item={item}
                    index={i}
                    players={players}
                    onChange={handleItemChange}
                    onRemove={handleRemoveItem}
                    onViewDetail={handleViewDetail}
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

          {addContentMutation.isPending && (
            <div className="flex items-center justify-center gap-2 py-2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-amber-400" />
              <span className="text-xs text-[var(--color-text-muted)]">Adding items…</span>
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
