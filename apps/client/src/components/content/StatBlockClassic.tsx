// ---------------------------------------------------------------------------
// StatBlockClassic — Classic D&D 5e stat block, 5etools-style parchment design
// ---------------------------------------------------------------------------
// Renders campaign content monster data in the iconic parchment stat block
// format: red top/bottom borders, ability score table, section dividers,
// serif typography on tan/parchment background.
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';
import './StatBlockClassic.css';

/** Data shape from campaign_content resolvedData for monsters */
interface MonsterData {
  name?: string;
  source?: string;
  size?: string;
  type?: string;
  alignment?: string | null;
  ac?: number;
  acNote?: string;
  hp?: number;
  hpFormula?: string;
  speed?: Record<string, number | string>;
  abilities?: Record<string, number>;
  savingThrows?: Record<string, string | number>;
  skills?: Record<string, string | number>;
  senses?: string | null;
  languages?: string | null;
  cr?: string;
  damageResistances?: unknown[];
  damageImmunities?: unknown[];
  conditionImmunities?: unknown[];
  traits?: Array<{ name: string; text: string }>;
  actions?: Array<{ name: string; text: string }>;
  bonusActions?: Array<{ name: string; text: string }>;
  reactions?: Array<{ name: string; text: string }>;
  legendaryActions?: Array<{ name: string; text: string }>;
  // Token & fluff
  hasToken?: boolean;
  tokenUrl?: string | null;
  fluffText?: string | null;
  fluffImageUrl?: string | null;
  fluffImageCredit?: string | null;
}

interface StatBlockClassicProps {
  data: Record<string, unknown>;
  name: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const SIZE_MAP: Record<string, string> = {
  T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan',
};

function expandSize(s: string): string {
  return SIZE_MAP[s] ?? s;
}

function abilityMod(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

function formatSpeed(speed: Record<string, number | string> | undefined): string {
  if (!speed || Object.keys(speed).length === 0) return '30 ft.';
  return Object.entries(speed)
    .map(([k, v]) => (k === 'walk' ? `${v} ft.` : `${k} ${v} ft.`))
    .join(', ');
}

function crToXp(cr: string): string {
  const XP_MAP: Record<string, string> = {
    '0': '0 or 10', '1/8': '25', '1/4': '50', '1/2': '100',
    '1': '200', '2': '450', '3': '700', '4': '1,100', '5': '1,800',
    '6': '2,300', '7': '2,900', '8': '3,900', '9': '5,000', '10': '5,900',
    '11': '7,200', '12': '8,400', '13': '10,000', '14': '11,500',
    '15': '13,000', '16': '15,000', '17': '18,000', '18': '20,000',
    '19': '22,000', '20': '25,000', '21': '33,000', '22': '41,000',
    '23': '50,000', '24': '62,000', '25': '75,000', '26': '90,000',
    '27': '105,000', '28': '120,000', '29': '135,000', '30': '155,000',
  };
  return XP_MAP[cr] ?? '0';
}

function flattenDamageList(items: unknown[]): string {
  return items.map(i => {
    if (typeof i === 'string') return i;
    if (typeof i === 'object' && i !== null) {
      const obj = i as Record<string, unknown>;
      const arr = (obj['immune'] ?? obj['resist'] ?? obj['vulnerable']) as string[] | undefined;
      const note = obj['note'] as string | undefined;
      if (arr) return arr.join(', ') + (note ? ` (${note})` : '');
    }
    return String(i);
  }).join(', ');
}

// ── Component ───────────────────────────────────────────────────────────────

export function StatBlockClassic({ data, name }: StatBlockClassicProps) {
  const d = data as unknown as MonsterData;
  const abilities = d.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const saves = d.savingThrows ?? {};
  const skills = d.skills ?? {};
  const hasFluff = !!(d.fluffText || d.fluffImageUrl);
  const [activeTab, setActiveTab] = useState<'stats' | 'info'>('stats');
  const [tokenError, setTokenError] = useState(false);

  // Reset state when switching between monsters
  useEffect(() => {
    setActiveTab('stats');
    setTokenError(false);
  }, [name, d.tokenUrl]);

  return (
    <div className="stat-block">
      {/* Tabs */}
      {hasFluff && (
        <div className="stat-block__tabs">
          <button
            type="button"
            className={`stat-block__tab ${activeTab === 'stats' ? 'stat-block__tab--active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            Stat Block
          </button>
          <button
            type="button"
            className={`stat-block__tab ${activeTab === 'info' ? 'stat-block__tab--active' : ''}`}
            onClick={() => setActiveTab('info')}
          >
            Info
          </button>
        </div>
      )}

      {/* ── Info tab ──────────────────────────────────────────────────────── */}
      {activeTab === 'info' && hasFluff && (
        <div className="stat-block__info">
          {d.fluffImageUrl && (
            <div className="stat-block__info-image">
              <img
                src={d.fluffImageUrl}
                alt={name}
                loading="lazy"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              {d.fluffImageCredit && (
                <p className="stat-block__info-credit">Art by {d.fluffImageCredit}</p>
              )}
            </div>
          )}
          {d.fluffText && (
            <div className="stat-block__info-text">
              {d.fluffText.split('\n').map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Stat Block tab ────────────────────────────────────────────────── */}
      {activeTab === 'stats' && (
        <>
          {/* Top bar */}
          <div className="stat-block__bar stat-block__bar--top" />

          {/* Token image (floating top-right, like 5etools) */}
          {d.tokenUrl && !tokenError && (
            <div className="stat-block__token">
              <img
                src={d.tokenUrl}
                alt={`${name} token`}
                loading="lazy"
                onError={() => setTokenError(true)}
              />
            </div>
          )}

          {/* Name & meta */}
          <div className="stat-block__header">
            <h2 className="stat-block__name">{name}</h2>
        <p className="stat-block__meta">
          {expandSize(String(d.size ?? 'M'))} {String(d.type ?? 'creature')}
          {d.alignment ? `, ${d.alignment}` : ''}
        </p>
      </div>

      <div className="stat-block__separator" />

      {/* Combat stats */}
      <div className="stat-block__property-block">
        <div className="stat-block__property">
          <span className="stat-block__property-name">Armor Class</span>{' '}
          <span className="stat-block__property-value">
            {d.ac ?? 10}{d.acNote ? ` (${d.acNote})` : ''}
          </span>
        </div>
        <div className="stat-block__property">
          <span className="stat-block__property-name">Hit Points</span>{' '}
          <span className="stat-block__property-value">
            {d.hp ?? 0}{d.hpFormula ? ` (${d.hpFormula})` : ''}
          </span>
        </div>
        <div className="stat-block__property">
          <span className="stat-block__property-name">Speed</span>{' '}
          <span className="stat-block__property-value">{formatSpeed(d.speed)}</span>
        </div>
      </div>

      <div className="stat-block__separator" />

      {/* Ability scores */}
      <table className="stat-block__abilities">
        <thead>
          <tr>
            {['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(a => (
              <th key={a}>{a}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(a => {
              const score = abilities[a] ?? 10;
              return (
                <td key={a}>
                  {score} ({abilityMod(score)})
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>

      <div className="stat-block__separator" />

      {/* Secondary stats */}
      <div className="stat-block__property-block">
        {Object.keys(saves).length > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Saving Throws</span>{' '}
            <span className="stat-block__property-value">
              {Object.entries(saves).map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)} ${typeof v === 'number' ? (v >= 0 ? `+${v}` : v) : v}`).join(', ')}
            </span>
          </div>
        )}
        {Object.keys(skills).length > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Skills</span>{' '}
            <span className="stat-block__property-value">
              {Object.entries(skills).map(([k, v]) => `${k.charAt(0).toUpperCase() + k.slice(1)} ${typeof v === 'number' ? (v >= 0 ? `+${v}` : v) : v}`).join(', ')}
            </span>
          </div>
        )}
        {(d.damageResistances?.length ?? 0) > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Damage Resistances</span>{' '}
            <span className="stat-block__property-value">{flattenDamageList(d.damageResistances!)}</span>
          </div>
        )}
        {(d.damageImmunities?.length ?? 0) > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Damage Immunities</span>{' '}
            <span className="stat-block__property-value">{flattenDamageList(d.damageImmunities!)}</span>
          </div>
        )}
        {(d.conditionImmunities?.length ?? 0) > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Condition Immunities</span>{' '}
            <span className="stat-block__property-value">{(d.conditionImmunities as string[]).join(', ')}</span>
          </div>
        )}
        {d.senses && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Senses</span>{' '}
            <span className="stat-block__property-value">{d.senses}</span>
          </div>
        )}
        {d.languages && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Languages</span>{' '}
            <span className="stat-block__property-value">{d.languages}</span>
          </div>
        )}
        <div className="stat-block__property">
          <span className="stat-block__property-name">Challenge</span>{' '}
          <span className="stat-block__property-value">
            {d.cr ?? '0'} ({crToXp(d.cr ?? '0')} XP)
          </span>
        </div>
      </div>

      <div className="stat-block__separator" />

      {/* Traits */}
      {(d.traits?.length ?? 0) > 0 && (
        <div className="stat-block__section">
          {d.traits!.map((t, i) => (
            <div key={i} className="stat-block__trait">
              <span className="stat-block__trait-name">{t.name}.</span>{' '}
              <span className="stat-block__trait-text">{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      {(d.actions?.length ?? 0) > 0 && (
        <div className="stat-block__section">
          <h3 className="stat-block__section-title">Actions</h3>
          {d.actions!.map((a, i) => (
            <div key={i} className="stat-block__trait">
              <span className="stat-block__trait-name">{a.name}.</span>{' '}
              <span className="stat-block__trait-text">{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Bonus Actions */}
      {(d.bonusActions?.length ?? 0) > 0 && (
        <div className="stat-block__section">
          <h3 className="stat-block__section-title">Bonus Actions</h3>
          {d.bonusActions!.map((a, i) => (
            <div key={i} className="stat-block__trait">
              <span className="stat-block__trait-name">{a.name}.</span>{' '}
              <span className="stat-block__trait-text">{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Reactions */}
      {(d.reactions?.length ?? 0) > 0 && (
        <div className="stat-block__section">
          <h3 className="stat-block__section-title">Reactions</h3>
          {d.reactions!.map((a, i) => (
            <div key={i} className="stat-block__trait">
              <span className="stat-block__trait-name">{a.name}.</span>{' '}
              <span className="stat-block__trait-text">{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Legendary Actions */}
      {(d.legendaryActions?.length ?? 0) > 0 && (
        <div className="stat-block__section">
          <h3 className="stat-block__section-title">Legendary Actions</h3>
          {d.legendaryActions!.map((a, i) => (
            <div key={i} className="stat-block__trait">
              <span className="stat-block__trait-name">{a.name}.</span>{' '}
              <span className="stat-block__trait-text">{a.text}</span>
            </div>
          ))}
        </div>
      )}

          {/* Bottom bar */}
          <div className="stat-block__bar stat-block__bar--bottom" />
        </>
      )}
    </div>
  );
}
