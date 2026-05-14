// ---------------------------------------------------------------------------
// ItemStatBlock — 5etools-style parchment item display
// Matches the StatBlockClassic aesthetic: red/gold gradient bars, serif
// typography, tan background — but laid out for D&D 5e items.
// ---------------------------------------------------------------------------

import './StatBlockClassic.css';

/** Data shape from campaign_content resolvedData for items */
interface ItemData {
  name?: string;
  source?: string;
  type?: string;
  rarity?: string;
  weight?: number;
  value?: number;
  description?: string;
  requiresAttunement?: boolean;
  damage?: string;
  damageType?: string;
  ac?: number;
  properties?: string[];
  baseItem?: string;
  tier?: string;
  isWeapon?: boolean;
  isArmor?: boolean;
  isSrd?: boolean;
  fluffImageUrl?: string | null;
  fluffImageCredit?: string | null;
}

interface ItemStatBlockProps {
  data: Record<string, unknown>;
  name: string;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const TYPE_MAP: Record<string, string> = {
  A: 'Ammunition', AF: 'Ammunition (Firearm)', AT: 'Artisan\'s Tools',
  EXP: 'Explosive', G: 'Adventuring Gear', GS: 'Gaming Set',
  HA: 'Heavy Armor', INS: 'Instrument', LA: 'Light Armor',
  M: 'Melee Weapon', MA: 'Medium Armor', MNT: 'Mount/Vehicle',
  P: 'Potion', R: 'Ranged Weapon', RD: 'Rod', RG: 'Ring',
  S: 'Shield', SC: 'Scroll', SCF: 'Spellcasting Focus', T: 'Tools',
  TAH: 'Tack and Harness', TG: 'Trade Good', VEH: 'Vehicle (Land)',
  SHP: 'Vehicle (Water)', WD: 'Wand', '$': 'Treasure',
  OTH: 'Other',
};

const DAMAGE_TYPE_MAP: Record<string, string> = {
  B: 'bludgeoning', P: 'piercing', S: 'slashing',
  A: 'acid', C: 'cold', F: 'fire', O: 'force',
  L: 'lightning', N: 'necrotic', I: 'poison',
  Y: 'psychic', R: 'radiant', T: 'thunder',
};

const PROPERTY_MAP: Record<string, string> = {
  F: 'Finesse', H: 'Heavy', L: 'Light', R: 'Reach',
  T: 'Thrown', '2H': 'Two-Handed', V: 'Versatile',
  A: 'Ammunition', LD: 'Loading', S: 'Special',
  M: 'Martial', BF: 'Burst Fire', RLD: 'Reload',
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

function expandDamageType(t: string): string {
  return DAMAGE_TYPE_MAP[t] ?? t;
}

function expandProperty(p: string): string {
  return PROPERTY_MAP[p] ?? p;
}

function formatValue(cp: number): string {
  if (cp >= 100) return `${Math.floor(cp / 100)} gp`;
  if (cp >= 10) return `${Math.floor(cp / 10)} sp`;
  return `${cp} cp`;
}

// ── Component ───────────────────────────────────────────────────────────────

export function ItemStatBlock({ data, name }: ItemStatBlockProps) {
  const d = data as unknown as ItemData;
  const rarity = String(d.rarity ?? 'none').toLowerCase();
  const rarityColor = RARITY_COLORS[rarity] ?? '#808080';
  const itemType = d.type ? expandType(String(d.type)) : 'Item';
  const properties = (d.properties ?? []).map(p => expandProperty(String(p)));

  return (
    <div className="stat-block">
      {/* Top bar */}
      <div className="stat-block__bar stat-block__bar--top" />

      {/* Name & meta */}
      <div className="stat-block__header">
        <h2 className="stat-block__name">{name}</h2>
        <p className="stat-block__meta">
          {itemType}
          {rarity !== 'none' && (
            <>, <span style={{ color: rarityColor, fontWeight: 700 }}>{rarity}</span></>
          )}
          {d.requiresAttunement && <> (requires attunement)</>}
        </p>
      </div>

      <div className="stat-block__separator" />

      {/* Core properties */}
      <div className="stat-block__property-block">
        {(d.isWeapon || d.damage) && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Damage</span>{' '}
            <span className="stat-block__property-value">
              {String(d.damage ?? '—')} {d.damageType ? expandDamageType(String(d.damageType)) : ''}
            </span>
          </div>
        )}
        {(d.isArmor || d.ac) && d.ac != null && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Armor Class</span>{' '}
            <span className="stat-block__property-value">{d.ac}</span>
          </div>
        )}
        {d.weight != null && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Weight</span>{' '}
            <span className="stat-block__property-value">{d.weight} lb.</span>
          </div>
        )}
        {d.value != null && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Cost</span>{' '}
            <span className="stat-block__property-value">{formatValue(d.value)}</span>
          </div>
        )}
        {properties.length > 0 && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Properties</span>{' '}
            <span className="stat-block__property-value">{properties.join(', ')}</span>
          </div>
        )}
        {d.tier && (
          <div className="stat-block__property">
            <span className="stat-block__property-name">Tier</span>{' '}
            <span className="stat-block__property-value">{String(d.tier)}</span>
          </div>
        )}
      </div>

      {/* Description */}
      {d.description && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__section">
            {d.description.split('\n').filter(Boolean).map((paragraph, i) => (
              <div key={i} className="stat-block__trait">
                <span className="stat-block__trait-text">{paragraph}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Fluff image — displayed after description */}
      {d.fluffImageUrl && (
        <div style={{
          width: '50%',
          margin: '0.5rem auto 0',
          position: 'relative',
        }}>
          <img
            src={d.fluffImageUrl}
            alt={name}
            loading="lazy"
            style={{
              width: '100%',
              display: 'block',
              objectFit: 'contain',
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          {d.fluffImageCredit && (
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
              Art: {d.fluffImageCredit}
            </span>
          )}
        </div>
      )}

      {/* Source */}
      {d.source && (
        <>
          <div className="stat-block__separator" />
          <div className="stat-block__property-block" style={{ paddingBottom: '0.25rem' }}>
            <div className="stat-block__property" style={{ opacity: 0.6, fontSize: '0.68rem' }}>
              <span className="stat-block__property-name">Source</span>{' '}
              <span className="stat-block__property-value">{d.source}</span>
            </div>
          </div>
        </>
      )}

      {/* Bottom bar */}
      <div className="stat-block__bar stat-block__bar--bottom" />
    </div>
  );
}
