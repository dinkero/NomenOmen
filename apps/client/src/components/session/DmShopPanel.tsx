// ---------------------------------------------------------------------------
// DmShopPanel — DM shop management panel — Milestone 5
//
// Redesigned: Fantasy merchant's ledger aesthetic.
// Uses dm-shop-* CSS classes for rich visual presentation.
// Renders inside FloatingPanel which provides its own header bar.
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

// ── Item type helpers ──────────────────────────────────────────────────────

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

function getTypeIcon(typeAbbr: string): string {
  if (typeAbbr === 'M' || typeAbbr === 'R') return '⚔';
  if (typeAbbr === 'HA' || typeAbbr === 'MA' || typeAbbr === 'LA' || typeAbbr === 'S') return '🛡';
  if (typeAbbr === 'P') return '🧪';
  if (typeAbbr === 'SC') return '📜';
  if (typeAbbr === 'RG') return '💍';
  if (typeAbbr === 'WD') return '✨';
  if (typeAbbr === 'RD') return '🔮';
  return '◆';
}

// ── Sub-views ──────────────────────────────────────────────────────────────

type PanelView = 'stock' | 'browse' | 'detail';

// ── Stock item card ────────────────────────────────────────────────────────

function StockItemCard({
  item,
  index,
  animDelay,
  players,
  onChange,
  onRemove,
  onViewDetail,
}: {
  item: ShopStockItem;
  index: number;
  animDelay: number;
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
  const typeIcon = getTypeIcon(typeAbbr);
  const isContentItem = !!item.contentData;
  const allowedCount = item.allowedPlayerIds?.length ?? 0;

  return (
    <div
      className="dm-shop-item-card dm-shop-item-enter"
      style={{ '--rarity-color': rc, animationDelay: `${animDelay}ms` } as React.CSSProperties}
    >
      {/* Rarity glow strip */}
      <div
        className="dm-shop-rarity-strip"
        style={{ background: `linear-gradient(90deg, transparent, ${rc}, transparent)` }}
      />

      {/* Remove button — hidden until hover */}
      <button
        className="dm-shop-remove-btn"
        onClick={() => onRemove(index)}
        title="Remove from shop"
      >
        ✕
      </button>

      {/* Item header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingRight: 24 }}>
        {isContentItem && (
          <div
            className="dm-shop-item-icon"
            style={{
              background: `${rc}15`,
              border: `1.5px solid ${rc}40`,
            }}
          >
            {typeIcon}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <button
            onClick={() => onViewDetail(index)}
            style={{
              all: 'unset',
              cursor: 'pointer',
              display: 'block',
              width: '100%',
              fontFamily: 'var(--font-display)',
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: '0.02em',
              color: 'var(--color-text)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              transition: 'color 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-gold)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-text)')}
            title="View full details"
          >
            {item.customName ?? 'Unknown Item'}
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
            {isContentItem && typeAbbr && (
              <span style={{ fontSize: 10, color: 'var(--color-text-dim)' }}>
                {expandType(typeAbbr)}
              </span>
            )}
            {rarity && rarity !== 'none' && (
              <span style={{ fontSize: 10, fontWeight: 600, color: rc }}>
                {rarity}
              </span>
            )}
            {item.contentSource && (
              <span style={{
                fontSize: 9,
                background: 'var(--color-surface-alt)',
                color: 'var(--color-text-dim)',
                borderRadius: 4,
                padding: '1px 5px',
              }}>
                {item.contentSource}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Price + Quantity controls */}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <div className="dm-shop-prop-row" style={{ flex: 1 }}>
          <span className="dm-shop-prop-label">🪙</span>
          <input
            type="number"
            min="0"
            className="dm-shop-prop-input"
            style={{ flex: 1 }}
            value={effectivePrice}
            onChange={(e) => {
              const val = Math.max(0, parseInt(e.target.value) || 0);
              onChange(index, { ...item, priceOverride: val });
            }}
          />
          {item.priceOverride != null && item.priceOverride !== item.price && (
            <button
              className="dm-shop-price-reset"
              onClick={() => onChange(index, { ...item, priceOverride: null })}
              title="Reset to original price"
            >
              ↺
            </button>
          )}
        </div>
        <div className="dm-shop-prop-row" style={{ flex: 0 }}>
          <span className="dm-shop-prop-label">Qty</span>
          <input
            type="number"
            min="0"
            placeholder="∞"
            className="dm-shop-prop-input"
            style={{ width: 56 }}
            value={item.quantity ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onChange(index, { ...item, quantity: v === '' ? null : Math.max(0, parseInt(v) || 0) });
            }}
          />
        </div>
      </div>

      {/* Player visibility */}
      <div style={{ marginTop: 8 }}>
        <button
          className="dm-shop-visibility-toggle"
          onClick={() => setShowPlayerSelect(!showPlayerSelect)}
        >
          <span
            className="dm-shop-visibility-chevron"
            data-expanded={showPlayerSelect}
          >
            ▸
          </span>
          <span>
            {allowedCount === 0
              ? '🌍 All players can buy'
              : `🔒 ${allowedCount} player${allowedCount !== 1 ? 's' : ''} allowed`}
          </span>
        </button>

        {showPlayerSelect && (
          <div className="dm-shop-visibility-panel">
            {players.length === 0 ? (
              <p style={{ fontSize: 10, color: 'var(--color-text-dim)', fontStyle: 'italic' }}>
                No players in campaign
              </p>
            ) : (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--color-text-muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!item.allowedPlayerIds || item.allowedPlayerIds.length === 0}
                    onChange={() => onChange(index, { ...item, allowedPlayerIds: null })}
                    className="dm-shop-visibility-checkbox"
                  />
                  All players
                </label>
                <div style={{ borderTop: '1px solid var(--color-border)', margin: '4px 0' }} />
                {players.map(p => {
                  const checked = !item.allowedPlayerIds || item.allowedPlayerIds.length === 0 || item.allowedPlayerIds.includes(p.userId);
                  return (
                    <label key={p.userId} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: 'var(--color-text)', cursor: 'pointer', padding: '1px 0' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const current = item.allowedPlayerIds ?? [];
                          if (current.length === 0) {
                            const allIds = players.map(pl => pl.userId).filter(id => id !== p.userId);
                            onChange(index, { ...item, allowedPlayerIds: allIds });
                          } else if (checked) {
                            const next = current.filter(id => id !== p.userId);
                            onChange(index, { ...item, allowedPlayerIds: next.length === 0 ? null : next });
                          } else {
                            onChange(index, { ...item, allowedPlayerIds: [...current, p.userId] });
                          }
                        }}
                        className="dm-shop-visibility-checkbox"
                      />
                      {p.username ?? p.userId.slice(0, 8)}
                      {p.characterName && (
                        <span style={{ color: 'var(--color-text-dim)' }}>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="dm-shop-back-btn" onClick={onBack}>
          ← Back
        </button>
        <div className="dm-shop-section-header" style={{ flex: 1 }}>
          <span className="dm-shop-section-title">Content Library</span>
        </div>
      </div>

      {/* Search */}
      <div style={{ position: 'relative' }}>
        <span style={{
          position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
          fontSize: 12, color: 'var(--color-text-dim)', pointerEvents: 'none',
        }}>
          🔍
        </span>
        <input
          type="search"
          placeholder="Search items…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="dm-shop-search-input"
        />
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 6 }}>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="dm-shop-filter-select"
        >
          <option value="">All Types</option>
          {['weapon', 'armor', 'potion', 'scroll', 'wondrous', 'adventuring_gear', 'tool', 'ring', 'rod', 'staff', 'wand'].map(t => (
            <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <select
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}
          className="dm-shop-filter-select"
        >
          <option value="">All Rarities</option>
          {['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'].map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {/* Item list */}
      <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {itemsQuery.isLoading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '24px 0' }}>
            <div className="dm-shop-spinner" />
          </div>
        ) : items.length === 0 ? (
          <div className="dm-shop-empty" style={{ padding: '20px 16px' }}>
            <span className="dm-shop-empty-icon">📦</span>
            <p className="dm-shop-empty-text">
              {search || typeFilter || rarityFilter
                ? 'No matching items found.'
                : 'No items imported yet. Import content in the campaign lobby.'}
            </p>
          </div>
        ) : (
          items.map((item, i) => {
            const isAlreadyInShop = existingContentIds.has(item.id);
            const isSelected = selected.has(item.id);
            const rarity = String(item.resolvedData.rarity ?? 'none').toLowerCase();
            const rc = RARITY_COLORS[rarity] ?? '#808080';
            const typeAbbr = String(item.resolvedData.type ?? 'G');
            const typeIcon = getTypeIcon(typeAbbr);
            const valueCp = typeof item.resolvedData.value === 'number' ? item.resolvedData.value : 0;
            const priceStr = valueCp > 0 ? formatValue(valueCp) : '—';

            return (
              <button
                key={item.id}
                onClick={() => !isAlreadyInShop && toggleSelect(item.id)}
                disabled={isAlreadyInShop}
                className="dm-shop-browse-item"
                data-selected={isSelected}
                style={{ animationDelay: `${i * 30}ms` }}
              >
                {/* Checkbox */}
                <span className="dm-shop-browse-checkbox">
                  {(isAlreadyInShop || isSelected) ? '✓' : ''}
                </span>

                {/* Icon */}
                <span
                  style={{
                    width: 26, height: 26, borderRadius: 6, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: `${rc}15`, border: `1px solid ${rc}35`,
                    fontSize: '0.65rem',
                  }}
                >
                  {typeIcon}
                </span>

                {/* Name + meta */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                    {item.name}
                  </p>
                  <p style={{ fontSize: 10, color: 'var(--color-text-muted)', margin: 0 }}>
                    {expandType(typeAbbr)} · <span style={{ color: rc, fontWeight: 600 }}>{rarity}</span> · {priceStr}
                  </p>
                </div>

                {isAlreadyInShop && (
                  <span style={{
                    fontSize: 9, color: 'var(--color-text-dim)',
                    background: 'var(--color-surface-alt)',
                    borderRadius: 4, padding: '2px 6px',
                  }}>
                    In shop
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Add selected bar */}
      {selected.size > 0 && (
        <div className="dm-shop-browse-add-bar">
          <button className="dm-shop-browse-add-btn" onClick={handleAdd}>
            Add {selected.size} item{selected.size !== 1 ? 's' : ''} to shop
          </button>
        </div>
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button className="dm-shop-back-btn" onClick={onBack}>
          ← Back
        </button>
        <span style={{
          flex: 1,
          fontFamily: 'var(--font-display)',
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: '0.03em',
          color: 'var(--color-text)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {item.customName ?? 'Item Details'}
        </span>
      </div>

      {item.contentData ? (
        <div style={{ background: '#fdf1dc', borderRadius: 8, overflow: 'hidden' }}>
          <ItemStatBlock data={item.contentData} name={item.customName ?? 'Item'} />
        </div>
      ) : (
        <div className="dm-shop-item-card" style={{ '--rarity-color': '#808080' } as React.CSSProperties}>
          <h4 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--color-text)',
            marginBottom: 8,
          }}>
            {item.customName ?? 'Custom Item'}
          </h4>
          {item.description && (
            <p style={{
              fontFamily: 'var(--font-body)',
              fontSize: 12,
              lineHeight: 1.6,
              color: 'var(--color-text-muted)',
              whiteSpace: 'pre-line',
            }}>
              {item.description}
            </p>
          )}
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Price: <span style={{ fontWeight: 600, color: 'var(--color-gold)' }}>{item.priceOverride ?? item.price} gp</span>
            </span>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Qty: <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{item.quantity === null ? '∞' : item.quantity}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function DmShopPanel({ campaignId }: DmShopPanelProps) {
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {shopQuery.isLoading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 0' }}>
          <div className="dm-shop-spinner" />
        </div>
      ) : (
        <>
          {/* ── Lantern toggle: Open / Close ──────────────────────────── */}
          <button
            className="dm-shop-lantern-toggle"
            data-open={shop?.isOpen ? 'true' : 'false'}
            onClick={handleToggleOpen}
            disabled={openShopMutation.isPending}
          >
            <div className="dm-shop-lantern" data-open={shop?.isOpen ? 'true' : 'false'}>
              {shop?.isOpen ? '🏮' : '🕯️'}
            </div>
            <div style={{ flex: 1 }}>
              <p style={{
                fontFamily: 'var(--font-display)',
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: '0.04em',
                color: shop?.isOpen ? 'var(--color-success)' : 'var(--color-text-muted)',
                margin: 0,
                transition: 'color 0.3s',
              }}>
                {openShopMutation.isPending
                  ? 'Updating…'
                  : shop?.isOpen
                    ? 'Shop is Open'
                    : 'Shop is Closed'}
              </p>
              <p style={{
                fontSize: 10,
                color: 'var(--color-text-dim)',
                margin: '2px 0 0 0',
              }}>
                {shop?.isOpen
                  ? 'Players can browse & buy · Click to close'
                  : 'Tap to open for your players'}
              </p>
            </div>
            <span style={{
              fontSize: 10,
              fontFamily: 'var(--font-display)',
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase' as const,
              padding: '4px 10px',
              borderRadius: 6,
              background: shop?.isOpen ? 'rgba(224, 82, 82, 0.1)' : 'rgba(61, 184, 122, 0.1)',
              color: shop?.isOpen ? 'var(--color-danger)' : 'var(--color-success)',
              transition: 'all 0.3s',
            }}>
              {shop?.isOpen ? 'Close' : 'Open'}
            </span>
          </button>

          {/* ── Shop name ─────────────────────────────────────────────── */}
          <div>
            <label style={{
              display: 'block',
              fontFamily: 'var(--font-display)',
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: '0.14em',
              textTransform: 'uppercase' as const,
              color: 'var(--color-text-dim)',
              marginBottom: 6,
            }}>
              Shop Name
            </label>
            <input
              className="dm-shop-name-input"
              value={shopName}
              onChange={(e) => { setShopName(e.target.value); setIsDirty(true); }}
              placeholder="Name your shop…"
            />
          </div>

          {/* ── Stock section ─────────────────────────────────────────── */}
          <div>
            {/* Section header with ornamental divider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <div className="dm-shop-section-header" style={{ flex: 1 }}>
                <span className="dm-shop-section-title">Wares</span>
              </div>
              <span className="dm-shop-count-badge">{stock.length}</span>
            </div>

            {/* Stock items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 350, overflowY: 'auto' }}>
              {stock.length === 0 ? (
                <div className="dm-shop-empty">
                  <span className="dm-shop-empty-icon">📦</span>
                  <p className="dm-shop-empty-text">
                    Your shelves are bare.<br />
                    Add wares from your content library.
                  </p>
                  <button className="dm-shop-add-btn" onClick={() => setView('browse')} style={{ width: 'auto', padding: '8px 20px' }}>
                    ✦ Browse Items
                  </button>
                </div>
              ) : (
                <>
                  {stock.map((item, i) => (
                    <StockItemCard
                      key={`${item.contentId ?? item.itemId ?? i}-${i}`}
                      item={item}
                      index={i}
                      animDelay={i * 50}
                      players={players}
                      onChange={handleItemChange}
                      onRemove={handleRemoveItem}
                      onViewDetail={handleViewDetail}
                    />
                  ))}

                  {/* Add more button */}
                  <button className="dm-shop-add-btn" onClick={() => setView('browse')}>
                    ✦ Add from Library
                  </button>
                </>
              )}
            </div>
          </div>

          {/* ── Save bar ──────────────────────────────────────────────── */}
          {isDirty && (
            <div className="dm-shop-save-bar">
              <button
                className="dm-shop-save-btn"
                onClick={handleSave}
                disabled={updateShopMutation.isPending}
              >
                {updateShopMutation.isPending ? 'Saving…' : '✦ Save Changes'}
              </button>
              <button
                className="dm-shop-cancel-btn"
                onClick={() => {
                  setShopName(shop?.name ?? 'General Store');
                  setStock(shop?.stock ?? []);
                  setIsDirty(false);
                }}
              >
                Cancel
              </button>
            </div>
          )}

          {/* Loading indicator for content additions */}
          {addContentMutation.isPending && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '8px 0' }}>
              <div className="dm-shop-spinner" />
              <span style={{ fontSize: 11, color: 'var(--color-text-muted)', fontFamily: 'var(--font-display)', letterSpacing: '0.04em' }}>
                Adding items…
              </span>
            </div>
          )}

          {/* Success message */}
          {updateShopMutation.isSuccess && !isDirty && (
            <p className="dm-shop-success-msg">✦ Saved & synced to players</p>
          )}
        </>
      )}
    </div>
  );
}
