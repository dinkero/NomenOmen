// ---------------------------------------------------------------------------
// DmBestiaryPanel — DM bestiary/monster browser panel (session overlay)
//
// Uses the campaign content library (same data source as the campaign lobby)
// so the bestiary looks identical in both views. Renders with lobby-content-*
// CSS classes and the classic parchment StatBlockClassic component.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { useContentBrowse } from '../../hooks/useContentLibrary';
import { StatBlockClassic } from '../content/StatBlockClassic';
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

// ── Props ─────────────────────────────────────────────────────────────────────

interface DmBestiaryPanelProps {
  campaignId: string;
  onClose: () => void;
}

// ── Main panel ────────────────────────────────────────────────────────────────

export function DmBestiaryPanel({ campaignId, onClose }: DmBestiaryPanelProps) {
  const [search, setSearch] = useState('');
  const [crFilter, setCrFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedMonsterId, setSelectedMonsterId] = useState<string | null>(null);

  const bestiaryQuery = useContentBrowse(campaignId, 'monster', {
    search: search || undefined,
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
                {search || crFilter || typeFilter ? 'No matching monsters.' : 'No monsters imported. Use Import tab in campaign lobby.'}
              </div>
            )}
          </div>
        </div>

        {/* Stat block detail — same as lobby */}
        <div
          className={`lobby-content-detail${selectedMonster ? '' : ' lobby-content-detail--empty'}`}
          style={{ background: selectedMonster ? '#fdf1dc' : 'transparent' }}
        >
          {selectedMonster ? (
            <MonsterDetail monster={selectedMonster} />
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

// ── Monster detail pane — fluff image + StatBlockClassic ──────────────────────

function MonsterDetail({ monster }: { monster: CampaignContentResolved }) {
  return (
    <div style={{ width: '100%' }}>
      {/* Fluff image — 5etools style: cropped from top if too tall */}
      {monster.resolvedData.fluffImageUrl ? (
        <div style={{
          width: '100%',
          maxHeight: 280,
          overflow: 'hidden',
          position: 'relative',
          borderBottom: '3px solid #e69a28',
        }}>
          <img
            src={String(monster.resolvedData.fluffImageUrl)}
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
          {monster.resolvedData.fluffImageCredit ? (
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
              Art: {String(monster.resolvedData.fluffImageCredit)}
            </span>
          ) : null}
        </div>
      ) : null}
      <StatBlockClassic key={monster.id} data={monster.resolvedData} name={monster.name} />
    </div>
  );
}
