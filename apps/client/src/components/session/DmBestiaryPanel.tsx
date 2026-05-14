// ---------------------------------------------------------------------------
// DmBestiaryPanel — DM bestiary/monster browser panel (session overlay)
//
// Uses the campaign content library (same data source as the campaign lobby)
// so the bestiary looks identical in both views. Renders with lobby-content-*
// CSS classes and the classic parchment StatBlockClassic component.
//
// ENHANCEMENT: The monster detail pane now includes a draggable token widget.
// The DM can drag the token image directly onto the PixiJS MapCanvas to spawn
// a token that inherits the monster's stats (name, HP, AC, image, size).
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';
import { useContentBrowse, useImportedSources } from '../../hooks/useContentLibrary';
import { StatBlockClassic } from '../content/StatBlockClassic';
import { TOKEN_DRAG_MIME, type TokenDragData } from './TokenBar';
import type { CampaignContentResolved } from '@nomenomen/shared';

// ── Constants ─────────────────────────────────────────────────────────────────

const MONSTER_TYPES = [
  'aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental',
  'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead',
];

const ALL_CRS = [
  '0', '1/8', '1/4', '1/2', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23',
  '24', '25', '26', '27', '28', '29', '30',
];

// ── Size helpers ──────────────────────────────────────────────────────────────

const SIZE_TO_GRID: Record<string, number> = {
  T: 1, S: 1, M: 1, L: 2, H: 3, G: 4,
  Tiny: 1, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4,
};

function sizeToGridDim(size: string): number {
  return SIZE_TO_GRID[size] ?? 1;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface DmBestiaryPanelProps {
  campaignId: string;
  onClose: () => void;
  /** Called when DM clicks "+ Add to Map" button (places at map center). */
  onAddToMap?: (monster: CampaignContentResolved) => void;
}

// ── Main panel ────────────────────────────────────────────────────────────────

export function DmBestiaryPanel({ campaignId, onClose, onAddToMap }: DmBestiaryPanelProps) {
  const [search, setSearch] = useState('');
  const [crFilter, setCrFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [selectedMonsterId, setSelectedMonsterId] = useState<string | null>(null);

  const importedSourcesQuery = useImportedSources(campaignId);
  const importedSources = importedSourcesQuery.data?.sources ?? [];
  const monsterSources = importedSources.filter(
    s => (s.contentCounts as Record<string, number> | null)?.monster,
  );

  const bestiaryQuery = useContentBrowse(campaignId, 'monster', {
    search: search || undefined,
    source: sourceFilter || undefined,
    crMin: crFilter || undefined,
    monsterType: typeFilter || undefined,
    limit: 100,
  });

  const monsters = bestiaryQuery.data?.items ?? [];
  const selectedMonster = monsters.find(m => m.id === selectedMonsterId) ?? null;

  return (
    <div className="dm-bestiary-panel">
      {/* Header */}
      <div className="dm-bestiary-header">
        <div className="dm-bestiary-title-row">
          <span className="dm-bestiary-title">
            Bestiary
            <span className="dm-bestiary-count-badge">{bestiaryQuery.data?.total ?? 0}</span>
          </span>
          <button type="button" onClick={onClose} className="dm-bestiary-close-btn">✕</button>
        </div>

        {/* Search + Filters — matches lobby layout */}
        <div className="dm-bestiary-search-row">
          <input
            type="search"
            placeholder="Search monsters…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setSelectedMonsterId(null); }}
            className="fantasy-input"
            style={{ flex: 1, fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="fantasy-input"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}
          >
            <option value="">Type</option>
            {MONSTER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            value={crFilter}
            onChange={(e) => setCrFilter(e.target.value)}
            className="fantasy-input"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem', width: '4rem' }}
          >
            <option value="">CR</option>
            {ALL_CRS.map(cr => <option key={cr} value={cr}>{cr}</option>)}
          </select>
          {monsterSources.length > 1 && (
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="fantasy-input"
              style={{ fontSize: '0.75rem', padding: '0.35rem 0.4rem' }}
            >
              <option value="">All Books</option>
              {monsterSources.map(s => <option key={s.source} value={s.source}>{s.sourceName}</option>)}
            </select>
          )}
        </div>
      </div>

      {/* Content: list + stat block — uses lobby-content-browser layout */}
      <div className="lobby-content-browser" style={{ height: '100%', borderTop: 'none' }}>
        {/* Monster list */}
        <div className="lobby-content-list">
          <div className="lobby-content-items">
            {bestiaryQuery.isLoading && (
              <div style={{ padding: '1rem', fontSize: '0.78rem', color: 'var(--color-text-dim)' }}>Loading…</div>
            )}
            {monsters.map(m => (
              <MonsterRow
                key={m.id}
                monster={m}
                isSelected={selectedMonsterId === m.id}
                onClick={() => setSelectedMonsterId(m.id)}
              />
            ))}
            {!bestiaryQuery.isLoading && monsters.length === 0 && (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--color-text-dim)', fontSize: '0.8rem' }}>
                {search || crFilter || typeFilter || sourceFilter ? 'No matching monsters.' : 'No monsters imported. Use Import tab in campaign lobby.'}
              </div>
            )}
          </div>
        </div>

        {/* Stat block detail — same as lobby + draggable token */}
        <div
          className={`lobby-content-detail${selectedMonster ? '' : ' lobby-content-detail--empty'}`}
          style={{ background: selectedMonster ? '#fdf1dc' : 'transparent' }}
        >
          {selectedMonster ? (
            <MonsterDetail monster={selectedMonster} onAddToMap={onAddToMap} />
          ) : (
            <p className="lobby-content-detail-empty">Select a creature to view its stat block</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Monster list row — identical to CampaignPage lobby ────────────────────────

function MonsterRow({ monster, isSelected, onClick }: {
  monster: CampaignContentResolved;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`lobby-content-item ${isSelected ? 'lobby-content-item--selected' : ''}`}
      onClick={onClick}
    >
      {/* Token thumbnail — fallback letter always visible, image overlays */}
      <span style={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(146, 38, 16, 0.1)', border: '1.5px solid rgba(146, 38, 16, 0.25)',
        fontSize: '0.65rem', color: '#922610', fontFamily: 'var(--font-display)', fontWeight: 700,
        position: 'relative', overflow: 'hidden',
      }}>
        {monster.name.charAt(0)}
        {monster.resolvedData.tokenUrl ? (
          <img
            src={String(monster.resolvedData.tokenUrl)}
            alt=""
            loading="lazy"
            style={{
              position: 'absolute', inset: 0,
              width: '100%', height: '100%', borderRadius: '50%',
              objectFit: 'cover',
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        ) : null}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p className="lobby-content-item-name">{monster.name}</p>
        <p className="lobby-content-item-meta">
          {String(monster.resolvedData.type ?? '')} · CR {String(monster.resolvedData.cr ?? '—')}
        </p>
      </div>
    </button>
  );
}

// ── Monster detail pane — fluff image + StatBlockClassic + draggable token ────

function MonsterDetail({ monster, onAddToMap }: {
  monster: CampaignContentResolved;
  onAddToMap?: (monster: CampaignContentResolved) => void;
}) {
  const d = monster.resolvedData;
  const tokenUrl = d.tokenUrl ? String(d.tokenUrl) : null;
  const fluffImageUrl = d.fluffImageUrl ? String(d.fluffImageUrl) : null;
  const imageUrl = tokenUrl ?? fluffImageUrl;
  const sizeStr = String(d.size ?? 'M');
  const dim = sizeToGridDim(sizeStr);
  const hp = Number(d.hp) || 0;
  const ac = Number(d.ac) || 10;
  const cr = String(d.cr ?? '0');
  const hpFormula = d.hpFormula ? String(d.hpFormula) : null;

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      const data: TokenDragData & { hpAverage?: number; hpFormula?: string | null; ac?: number; cr?: string; monsterId?: string } = {
        source: 'token-bar',
        label: monster.name,
        tokenType: 'npc',
        width: dim,
        height: dim,
        imageUrl: imageUrl ?? undefined,
        iconColor: '#922610',
        // Extra bestiary fields — handled by MapPage's handleTokenDrop
        hpAverage: hp,
        hpFormula,
        ac,
        cr,
        monsterId: monster.id,
      };

      e.dataTransfer.setData(TOKEN_DRAG_MIME, JSON.stringify(data));
      e.dataTransfer.effectAllowed = 'copy';

      // Custom drag ghost — circular token preview
      const ghost = document.createElement('div');
      if (imageUrl) {
        ghost.style.cssText = `
          width: 56px; height: 56px; border-radius: 50%;
          border: 3px solid #e69a28;
          overflow: hidden;
          position: fixed; top: -200px; left: -200px;
          pointer-events: none;
          box-shadow: 0 4px 16px rgba(0,0,0,0.5);
        `;
        const img = document.createElement('img');
        img.src = imageUrl;
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
        ghost.appendChild(img);
      } else {
        ghost.style.cssText = `
          width: 56px; height: 56px; border-radius: 50%;
          background: rgba(146, 38, 16, 0.15);
          border: 3px solid #e69a28;
          display: flex; align-items: center; justify-content: center;
          font-size: 22px; font-weight: bold; color: #922610;
          font-family: 'Libre Baskerville', Georgia, serif;
          position: fixed; top: -200px; left: -200px;
          pointer-events: none;
          box-shadow: 0 4px 16px rgba(0,0,0,0.5);
        `;
        ghost.textContent = monster.name.charAt(0);
      }
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 28, 28);
      requestAnimationFrame(() => {
        document.body.removeChild(ghost);
      });
    },
    [monster, dim, imageUrl, hp, hpFormula, ac, cr],
  );

  return (
    <div style={{ width: '100%', position: 'relative' }}>
      {/* ── Draggable token widget — fixed above the stat block ─────────── */}
      <div className="bestiary-token-dock">
        <div
          className="bestiary-token-draggable"
          draggable
          onDragStart={handleDragStart}
          title={`Drag ${monster.name} onto the map to create a token\nHP ${hp} · AC ${ac} · CR ${cr}`}
          aria-label={`Drag ${monster.name} token onto the map`}
          role="img"
        >
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={`${monster.name} token`}
              className="bestiary-token-img"
              loading="lazy"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
          ) : (
            <span className="bestiary-token-initial">{monster.name.charAt(0)}</span>
          )}
          <div className="bestiary-token-drag-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-2.5 w-2.5">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
        </div>
        <div className="bestiary-token-info">
          <span className="bestiary-token-name">{monster.name}</span>
          <span className="bestiary-token-stats">
            HP {hp} · AC {ac} · CR {cr}
          </span>
          <span className="bestiary-token-hint">
            ⇱ Drag onto map
          </span>
        </div>
        {onAddToMap && (
          <button
            type="button"
            className="bestiary-token-add-btn"
            onClick={() => onAddToMap(monster)}
            title="Place token at map center"
            aria-label={`Add ${monster.name} to map at center`}
          >
            + Add to Map
          </button>
        )}
      </div>

      {/* Fluff image — 5etools style: cropped from top if too tall */}
      {fluffImageUrl ? (
        <div style={{
          width: '100%',
          maxHeight: 280,
          overflow: 'hidden',
          position: 'relative',
          borderBottom: '3px solid #e69a28',
        }}>
          <img
            src={fluffImageUrl}
            alt={monster.name}
            loading="lazy"
            style={{
              width: '100%',
              display: 'block',
              objectFit: 'cover',
              objectPosition: 'top center',
              minHeight: 180,
              maxHeight: 280,
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          {d.fluffImageCredit ? (
            <span style={{
              position: 'absolute',
              bottom: 4,
              right: 8,
              fontSize: '0.58rem',
              fontStyle: 'italic',
              color: 'rgba(88, 23, 13, 0.6)',
              background: 'rgba(253, 241, 220, 0.85)',
              padding: '0.1rem 0.4rem',
              borderRadius: 3,
            }}>
              Art: {String(d.fluffImageCredit)}
            </span>
          ) : null}
        </div>
      ) : null}
      <StatBlockClassic key={monster.id} data={monster.resolvedData} name={monster.name} />
    </div>
  );
}
