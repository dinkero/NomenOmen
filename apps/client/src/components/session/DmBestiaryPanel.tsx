// ---------------------------------------------------------------------------
// DmBestiaryPanel — DM bestiary/monster browser floating panel
//
// Searchable, filterable list of SRD monsters with stat block display.
// "Add to Map" creates a token on the active map.
// Dark-fantasy glassmorphism aesthetic matching the rest of the VTT UI.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { useSrdMonsters } from '../../hooks/useSrd';
import type { SrdMonster } from '../../types';
import { StatBlock5etools } from './StatBlock5etools';

// ── CR ordering helper ────────────────────────────────────────────────────────

const CR_ORDER: Record<string, number> = {
  '0': 0, '1/8': 0.125, '1/4': 0.25, '1/2': 0.5,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  '10': 10, '11': 11, '12': 12, '13': 13, '14': 14, '15': 15, '16': 16,
  '17': 17, '18': 18, '19': 19, '20': 20, '21': 21, '22': 22, '23': 23,
  '24': 24, '25': 25, '26': 26, '27': 27, '28': 28, '29': 29, '30': 30,
};

function crToNum(cr: string): number {
  return CR_ORDER[cr] ?? 0;
}

function abilityMod(score: number): string {
  const m = Math.floor((score - 10) / 2);
  return m >= 0 ? `+${m}` : `${m}`;
}

const CR_COLORS: Record<string, string> = {
  '0': '#94a3b8', '1/8': '#94a3b8', '1/4': '#94a3b8', '1/2': '#4ade80',
  '1': '#4ade80', '2': '#4ade80', '3': '#4ade80', '4': '#fbbf24',
  '5': '#fbbf24', '6': '#fbbf24', '7': '#fbbf24', '8': '#f97316',
  '9': '#f97316', '10': '#f97316', '11': '#ef4444', '12': '#ef4444',
};
function crColor(cr: string): string {
  const num = crToNum(cr);
  if (num <= 0) return '#94a3b8';
  if (num < 4) return '#4ade80';
  if (num < 8) return '#fbbf24';
  if (num < 12) return '#f97316';
  return '#ef4444';
}

const ABILITY_LABELS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;
const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

const COMMON_CRS = ['1/8', '1/4', '1/2', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const MONSTER_TYPES = ['beast', 'humanoid', 'undead', 'giant', 'dragon', 'fiend', 'celestial', 'construct', 'elemental', 'fey', 'monstrosity', 'ooze', 'plant'];

interface DmBestiaryPanelProps {
  onClose: () => void;
  onAddToMap?: (monster: SrdMonster) => void;
}

// ── Monster stat block ────────────────────────────────────────────────────────

function MonsterStatBlock({ monster, onAddToMap, onClose: onCloseCard }: {
  monster: SrdMonster;
  onAddToMap?: (m: SrdMonster) => void;
  onClose: () => void;
}) {
  return (
    <div className="dm-bestiary-statblock">
      {/* Header */}
      <div className="dm-bestiary-statblock-header">
        <div>
          <h3 className="dm-bestiary-monster-name">{monster.name}</h3>
          <p className="dm-bestiary-monster-meta">
            {monster.size} {monster.type}{monster.alignment ? `, ${monster.alignment}` : ''}
          </p>
        </div>
        <div className="flex gap-2 items-start">
          {onAddToMap && (
            <button
              type="button"
              onClick={() => onAddToMap(monster)}
              className="dm-bestiary-add-btn"
              title="Add to map as token"
            >
              + Map
            </button>
          )}
          <button type="button" onClick={onCloseCard} className="dm-bestiary-close-btn">✕</button>
        </div>
      </div>

      {/* AC / HP / Speed */}
      <div className="dm-bestiary-divider" />
      <div className="dm-bestiary-stats-row">
        <span><strong>AC</strong> {monster.ac}{monster.acNotes ? ` (${monster.acNotes})` : ''}</span>
        <span><strong>HP</strong> {monster.hpAverage}{monster.hpFormula ? ` (${monster.hpFormula})` : ''}</span>
        <span><strong>Speed</strong> {Object.entries(monster.speed).map(([k, v]) => `${k} ${v}ft`).join(', ')}</span>
      </div>

      {/* Ability Scores */}
      <div className="dm-bestiary-divider" />
      <div className="dm-bestiary-ability-row">
        {ABILITY_LABELS.map((label, i) => {
          const key = ABILITY_KEYS[i]!;
          const score = monster[key];
          return (
            <div key={label} className="dm-bestiary-ability-cell">
              <span className="dm-bestiary-ability-label">{label}</span>
              <span className="dm-bestiary-ability-score">{score}</span>
              <span className="dm-bestiary-ability-mod">{abilityMod(score)}</span>
            </div>
          );
        })}
      </div>

      {/* Saving throws, skills */}
      <div className="dm-bestiary-divider" />
      {Object.keys(monster.savingThrows).length > 0 && (
        <p className="dm-bestiary-detail-line">
          <strong>Saving Throws</strong>{' '}
          {Object.entries(monster.savingThrows).map(([k, v]) => `${k.slice(0, 3).toUpperCase()} ${v >= 0 ? '+' : ''}${v}`).join(', ')}
        </p>
      )}
      {Object.keys(monster.skills).length > 0 && (
        <p className="dm-bestiary-detail-line">
          <strong>Skills</strong>{' '}
          {Object.entries(monster.skills).map(([k, v]) => `${k} ${v >= 0 ? '+' : ''}${v}`).join(', ')}
        </p>
      )}
      {monster.damageResistances.length > 0 && (
        <p className="dm-bestiary-detail-line">
          <strong>Resistances</strong> {monster.damageResistances.join(', ')}
        </p>
      )}
      {monster.damageImmunities.length > 0 && (
        <p className="dm-bestiary-detail-line">
          <strong>Immunities</strong> {monster.damageImmunities.join(', ')}
        </p>
      )}
      {monster.conditionImmunities.length > 0 && (
        <p className="dm-bestiary-detail-line">
          <strong>Condition Immunities</strong> {monster.conditionImmunities.join(', ')}
        </p>
      )}
      {monster.senses && (
        <p className="dm-bestiary-detail-line">
          <strong>Senses</strong> {monster.senses}
        </p>
      )}
      {monster.languages && (
        <p className="dm-bestiary-detail-line">
          <strong>Languages</strong> {monster.languages}
        </p>
      )}

      {/* Traits */}
      {monster.traits.length > 0 && (
        <>
          <div className="dm-bestiary-divider" />
          {monster.traits.map((t, i) => (
            <div key={i} className="dm-bestiary-action-block">
              <p className="dm-bestiary-action-name">{t.name}.</p>
              <p className="dm-bestiary-action-desc">{t.desc}</p>
            </div>
          ))}
        </>
      )}

      {/* Actions */}
      {monster.actions.length > 0 && (
        <>
          <div className="dm-bestiary-divider" />
          <p className="dm-bestiary-section-title">Actions</p>
          {monster.actions.map((a, i) => (
            <div key={i} className="dm-bestiary-action-block">
              <p className="dm-bestiary-action-name">{a.name}.{a.attackBonus !== undefined && (
                <span className="dm-bestiary-attack-bonus"> +{a.attackBonus} to hit</span>
              )}</p>
              <p className="dm-bestiary-action-desc">{a.desc}</p>
            </div>
          ))}
        </>
      )}

      {/* Reactions */}
      {monster.reactions.length > 0 && (
        <>
          <div className="dm-bestiary-divider" />
          <p className="dm-bestiary-section-title">Reactions</p>
          {monster.reactions.map((r, i) => (
            <div key={i} className="dm-bestiary-action-block">
              <p className="dm-bestiary-action-name">{r.name}.</p>
              <p className="dm-bestiary-action-desc">{r.desc}</p>
            </div>
          ))}
        </>
      )}

      {/* Legendary Actions */}
      {monster.legendaryActions.length > 0 && (
        <>
          <div className="dm-bestiary-divider" />
          <p className="dm-bestiary-section-title">Legendary Actions</p>
          {monster.legendaryActions.map((la, i) => (
            <div key={i} className="dm-bestiary-action-block">
              <p className="dm-bestiary-action-name">{la.name}.</p>
              <p className="dm-bestiary-action-desc">{la.desc}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ── Monster list row ──────────────────────────────────────────────────────────

function MonsterRow({ monster, isSelected, onClick }: {
  monster: SrdMonster;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`dm-bestiary-monster-row ${isSelected ? 'dm-bestiary-monster-row--active' : ''}`}
    >
      <div className="dm-bestiary-row-main">
        <span className="dm-bestiary-row-name">{monster.name}</span>
        <div className="dm-bestiary-row-meta">
          <span className="dm-bestiary-row-type">{monster.type}</span>
          <span className="dm-bestiary-row-size">{monster.size}</span>
        </div>
      </div>
      <div className="dm-bestiary-row-stats">
        <span
          className="dm-bestiary-cr-badge"
          style={{ color: crColor(monster.cr), borderColor: crColor(monster.cr) + '60' }}
        >
          CR {monster.cr}
        </span>
        <span className="dm-bestiary-row-hp">
          <span style={{ opacity: 0.5 }}>HP</span> {monster.hpAverage}
        </span>
        <span className="dm-bestiary-row-ac">
          <span style={{ opacity: 0.5 }}>AC</span> {monster.ac}
        </span>
      </div>
    </button>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export function DmBestiaryPanel({ onClose, onAddToMap }: DmBestiaryPanelProps) {
  const [search, setSearch] = useState('');
  const [crFilter, setCrFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedMonster, setSelectedMonster] = useState<SrdMonster | null>(null);

  const { data, isLoading } = useSrdMonsters({
    search: search || undefined,
    cr: crFilter || undefined,
    type: typeFilter || undefined,
    limit: 50,
  });

  const monsters = data?.monsters ?? [];

  return (
    <div className="dm-bestiary-panel">
      {/* Header */}
      <div className="dm-bestiary-header">
        <div className="dm-bestiary-title-row">
          <span className="dm-bestiary-title">Bestiary</span>
          <button type="button" onClick={onClose} className="dm-bestiary-close-btn">✕</button>
        </div>

        {/* Search */}
        <input
          type="search"
          placeholder="Search monsters…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="dm-bestiary-search"
        />

        {/* Filters */}
        <div className="dm-bestiary-filters">
          <select
            value={crFilter}
            onChange={(e) => setCrFilter(e.target.value)}
            className="dm-bestiary-filter-select"
          >
            <option value="">All CRs</option>
            {COMMON_CRS.map((cr) => (
              <option key={cr} value={cr}>CR {cr}</option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="dm-bestiary-filter-select"
          >
            <option value="">All Types</option>
            {MONSTER_TYPES.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Content: list + stat block */}
      <div className="dm-bestiary-content">
        {/* Monster list */}
        <div className="dm-bestiary-list">
          {isLoading ? (
            <div className="dm-bestiary-loading">Loading…</div>
          ) : monsters.length === 0 ? (
            <div className="dm-bestiary-empty">No monsters found</div>
          ) : (
            monsters.map((m) => (
              <MonsterRow
                key={m.id}
                monster={m}
                isSelected={selectedMonster?.id === m.id}
                onClick={() => setSelectedMonster(prev => prev?.id === m.id ? null : m)}
              />
            ))
          )}
        </div>

        {/* Stat block panel */}
        {selectedMonster && (
          <div className="dm-bestiary-detail">
            <StatBlock5etools
              monster={selectedMonster}
              onAddToMap={onAddToMap ? (m) => onAddToMap(m as SrdMonster) : undefined}
              onClose={() => setSelectedMonster(null)}
              showAddToMap={!!onAddToMap}
            />
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="dm-bestiary-footer">
        <span className="dm-bestiary-count">
          {isLoading ? '…' : `${monsters.length} monster${monsters.length !== 1 ? 's' : ''}`}
          {(crFilter || typeFilter || search) ? ' (filtered)' : ''}
        </span>
        {data && data.total > monsters.length && (
          <span className="dm-bestiary-more">+{data.total - monsters.length} more — refine search</span>
        )}
      </div>
    </div>
  );
}
