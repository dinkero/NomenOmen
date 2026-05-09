// ---------------------------------------------------------------------------
// StatBlock5etools — Classic D&D 5e stat block component
//
// Accepts either a SrdMonster (our DB type) or a raw 5etools JSON monster.
// Renders in the standard D&D 5e stat block format.
//
// ┌─────────────────────────────────────────────┐
// │ GOBLIN                         Small humanoid │
// │ AC 15 (leather, shield) │ HP 7 (2d6) │ 30ft  │
// ├──────────────────────────────────────────────┤
// │ STR  DEX  CON  INT  WIS  CHA                 │
// │  8   14    10    10   8   8                   │
// │ -1   +2    0    0    -1  -1                   │
// ├──────────────────────────────────────────────┤
// │ Saving Throws... Skills... Senses... Lang...  │
// ├──────────────────────────────────────────────┤
// │ TRAITS                                        │
// │ Nimble Escape. The goblin can take...         │
// ├──────────────────────────────────────────────┤
// │ ACTIONS                                       │
// │ Scimitar. Melee Weapon Attack: +4 to hit...   │
// └─────────────────────────────────────────────┘
// ---------------------------------------------------------------------------

import type { SrdMonster } from '../../types';

// ── Normalized stat block type (unified between SrdMonster and 5etools JSON) ──

interface NormalizedStatBlock {
  name: string;
  size: string;
  type: string;
  alignment: string;
  cr: string;
  ac: number;
  acNotes?: string;
  hpAverage: number;
  hpFormula?: string;
  speed: Record<string, number>;
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
  savingThrows: Record<string, number>;
  skills: Record<string, number>;
  damageResistances: string[];
  damageImmunities: string[];
  conditionImmunities: string[];
  senses?: string;
  languages?: string;
  traits: Array<{ name: string; desc: string }>;
  actions: Array<{ name: string; desc: string; attackBonus?: number; damage?: string }>;
  bonusActions: Array<{ name: string; desc: string }>;
  reactions: Array<{ name: string; desc: string }>;
  legendaryActions: Array<{ name: string; desc: string }>;
}

// ── 5etools JSON monster shape (partial — enough for normalization) ──────────

interface FivEtoolsMonster {
  name?: string;
  size?: string | string[];
  type?: string | { type: string; tags?: string[] };
  alignment?: string | string[];
  cr?: string | { cr: string };
  ac?: number | Array<number | { ac: number; from?: string[] }>;
  hp?: { average?: number; formula?: string } | number;
  speed?: Record<string, number | { number: number; condition?: string }> | number;
  str?: number; dex?: number; con?: number;
  int?: number; wis?: number; cha?: number;
  save?: Record<string, string | number>;
  skill?: Record<string, string | number>;
  resist?: string | string[];
  immune?: string | string[];
  conditionImmune?: string | string[];
  senses?: string | string[];
  languages?: string | string[];
  trait?: Array<{ name?: string; entries?: unknown[] }>;
  action?: Array<{ name?: string; entries?: unknown[]; attack?: unknown[] }>;
  bonus?: Array<{ name?: string; entries?: unknown[] }>;
  reaction?: Array<{ name?: string; entries?: unknown[] }>;
  legendary?: Array<{ name?: string; entries?: unknown[] }>;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function abilityMod(score: number): string {
  const m = Math.floor((score - 10) / 2);
  return m >= 0 ? `+${m}` : `${m}`;
}

function signedMod(val: number | string): string {
  const n = typeof val === 'string' ? parseInt(val, 10) : val;
  if (isNaN(n)) return String(val);
  return n >= 0 ? `+${n}` : `${n}`;
}

const ABILITY_LABELS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;
const ABILITY_KEYS: Array<keyof Pick<NormalizedStatBlock, 'str'|'dex'|'con'|'int'|'wis'|'cha'>> =
  ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const CR_COLORS: Record<string, string> = {};
function crColor(cr: string): string {
  const crMap: Record<string, number> = {
    '0': 0, '1/8': 0.125, '1/4': 0.25, '1/2': 0.5,
  };
  const num = crMap[cr] ?? parseFloat(cr) ?? 0;
  if (num <= 0) return '#94a3b8';
  if (num < 4) return '#4ade80';
  if (num < 8) return '#fbbf24';
  if (num < 12) return '#f97316';
  return '#ef4444';
}

// ── SrdMonster normalizer ─────────────────────────────────────────────────────

function normalizeFromSrd(m: SrdMonster): NormalizedStatBlock {
  return {
    name: m.name,
    size: m.size,
    type: m.type,
    alignment: m.alignment ?? '',
    cr: m.cr,
    ac: m.ac,
    acNotes: m.acNotes ?? undefined,
    hpAverage: m.hpAverage,
    hpFormula: m.hpFormula ?? undefined,
    speed: m.speed as Record<string, number>,
    str: m.str, dex: m.dex, con: m.con,
    int: m.int, wis: m.wis, cha: m.cha,
    savingThrows: (m.savingThrows ?? {}) as Record<string, number>,
    skills: (m.skills ?? {}) as Record<string, number>,
    damageResistances: m.damageResistances ?? [],
    damageImmunities: m.damageImmunities ?? [],
    conditionImmunities: m.conditionImmunities ?? [],
    senses: m.senses ?? undefined,
    languages: m.languages ?? undefined,
    traits: (m.traits ?? []) as NormalizedStatBlock['traits'],
    actions: (m.actions ?? []) as NormalizedStatBlock['actions'],
    bonusActions: (m.bonusActions ?? []) as NormalizedStatBlock['bonusActions'],
    reactions: (m.reactions ?? []) as NormalizedStatBlock['reactions'],
    legendaryActions: (m.legendaryActions ?? []) as NormalizedStatBlock['legendaryActions'],
  };
}

// ── 5etools JSON normalizer ───────────────────────────────────────────────────

function extractEntryText(entries: unknown[]): string {
  return entries
    .map((e) => {
      if (typeof e === 'string') return e;
      if (typeof e === 'object' && e !== null && 'entries' in e) {
        return extractEntryText((e as { entries: unknown[] }).entries);
      }
      return '';
    })
    .filter(Boolean)
    .join(' ');
}

function normalizeActions(
  arr: FivEtoolsMonster['action'],
): NormalizedStatBlock['actions'] {
  if (!arr) return [];
  return arr.map((a) => ({
    name: a.name ?? '',
    desc: extractEntryText(a.entries ?? []),
    attackBonus: undefined,
  }));
}

function normalizeSimpleArray(
  arr: Array<{ name?: string; entries?: unknown[] }> | undefined,
): Array<{ name: string; desc: string }> {
  if (!arr) return [];
  return arr.map((a) => ({ name: a.name ?? '', desc: extractEntryText(a.entries ?? []) }));
}

function normalizeFromFiveEtools(raw: FivEtoolsMonster): NormalizedStatBlock {
  // Name
  const name = raw.name ?? 'Unknown';

  // Size
  const sizeRaw = raw.size;
  const size = Array.isArray(sizeRaw) ? sizeRaw[0] ?? 'Medium' : sizeRaw ?? 'Medium';
  const SIZE_NAMES: Record<string, string> = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
  const sizeLabel = SIZE_NAMES[size] ?? size;

  // Type
  const typeRaw = raw.type;
  const type = typeof typeRaw === 'object' && typeRaw !== null
    ? typeRaw.type + (typeRaw.tags?.length ? ` (${typeRaw.tags.join(', ')})` : '')
    : typeRaw ?? 'unknown';

  // Alignment
  const alignment = Array.isArray(raw.alignment) ? raw.alignment.join(' ') : raw.alignment ?? '';

  // CR
  const crRaw = raw.cr;
  const cr = typeof crRaw === 'object' && crRaw !== null ? crRaw.cr : crRaw ?? '0';

  // AC
  let ac = 10;
  let acNotes: string | undefined;
  if (Array.isArray(raw.ac)) {
    const first = raw.ac[0];
    if (typeof first === 'number') {
      ac = first;
    } else if (typeof first === 'object' && first !== null) {
      ac = first.ac;
      if (first.from?.length) acNotes = first.from.join(', ');
    }
  } else if (typeof raw.ac === 'number') {
    ac = raw.ac;
  }

  // HP
  let hpAverage = 0;
  let hpFormula: string | undefined;
  if (typeof raw.hp === 'object' && raw.hp !== null) {
    hpAverage = raw.hp.average ?? 0;
    hpFormula = raw.hp.formula;
  } else if (typeof raw.hp === 'number') {
    hpAverage = raw.hp;
  }

  // Speed
  const speed: Record<string, number> = {};
  if (typeof raw.speed === 'number') {
    speed.walk = raw.speed;
  } else if (raw.speed && typeof raw.speed === 'object') {
    for (const [k, v] of Object.entries(raw.speed)) {
      speed[k] = typeof v === 'number' ? v : (v as { number: number }).number;
    }
  }

  // Ability scores
  const str = raw.str ?? 10; const dex = raw.dex ?? 10;
  const con = raw.con ?? 10; const int = raw.int ?? 10;
  const wis = raw.wis ?? 10; const cha = raw.cha ?? 10;

  // Saving throws
  const savingThrows: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.save ?? {})) {
    savingThrows[k] = parseInt(String(v), 10) || 0;
  }

  // Skills
  const skills: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.skill ?? {})) {
    skills[k] = parseInt(String(v), 10) || 0;
  }

  // Immunities/resistances
  const toStringArray = (v: string | string[] | undefined): string[] =>
    !v ? [] : Array.isArray(v) ? v : [v];

  return {
    name, size: sizeLabel, type, alignment, cr,
    ac, acNotes, hpAverage, hpFormula,
    speed, str, dex, con, int, wis, cha,
    savingThrows, skills,
    damageResistances: toStringArray(raw.resist as string | string[] | undefined),
    damageImmunities: toStringArray(raw.immune as string | string[] | undefined),
    conditionImmunities: toStringArray(raw.conditionImmune as string | string[] | undefined),
    senses: Array.isArray(raw.senses) ? raw.senses.join(', ') : raw.senses,
    languages: Array.isArray(raw.languages) ? raw.languages.join(', ') : raw.languages,
    traits: normalizeSimpleArray(raw.trait),
    actions: normalizeActions(raw.action),
    bonusActions: normalizeSimpleArray(raw.bonus),
    reactions: normalizeSimpleArray(raw.reaction),
    legendaryActions: normalizeSimpleArray(raw.legendary),
  };
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface StatBlock5etoolsProps {
  /** Our SrdMonster from the DB (preferred). */
  monster?: SrdMonster;
  /** Raw 5etools JSON monster object (fallback / import path). */
  rawMonster?: Record<string, unknown>;
  /** Called when "Add to Map" button is clicked. */
  onAddToMap?: (monster: SrdMonster | Record<string, unknown>) => void;
  /** Called when the close button is clicked. */
  onClose?: () => void;
  /** If false, the Add to Map button is hidden. */
  showAddToMap?: boolean;
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function Divider() {
  return (
    <div
      className="my-2 h-px w-full"
      style={{ background: 'linear-gradient(to right, transparent, #b45309, transparent)' }}
    />
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <p
      className="mt-1 mb-0.5 text-[11px] font-bold uppercase tracking-widest"
      style={{ color: '#b45309', letterSpacing: '0.1em' }}
    >
      {children}
    </p>
  );
}

function ActionBlock({ name, desc, attackBonus, damage }: {
  name: string;
  desc: string;
  attackBonus?: number;
  damage?: string;
}) {
  return (
    <div className="mb-1.5 text-[11px] leading-relaxed">
      <span style={{ color: '#f59e0b', fontWeight: 600 }}>
        {name}
        {attackBonus !== undefined && <span style={{ color: '#94a3b8' }}> (+{attackBonus} to hit)</span>}
        {'.'}
      </span>
      {' '}
      <span style={{ color: '#cbd5e1' }}>{desc}</span>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function StatBlock5etools({
  monster: srdMonster,
  rawMonster,
  onAddToMap,
  onClose,
  showAddToMap = true,
}: StatBlock5etoolsProps) {
  // Normalize the monster data from whichever source is provided
  const m: NormalizedStatBlock | null = srdMonster
    ? normalizeFromSrd(srdMonster)
    : rawMonster
      ? normalizeFromFiveEtools(rawMonster as FivEtoolsMonster)
      : null;

  if (!m) {
    return (
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-xs text-[var(--color-text-muted)]">
        No monster data provided.
      </div>
    );
  }

  const color = crColor(m.cr);

  return (
    <div
      className="relative rounded-lg border shadow-xl overflow-hidden"
      style={{
        background: 'linear-gradient(160deg, #1e1008 0%, #1a1a1a 60%, #0f0f0f 100%)',
        borderColor: '#b4530960',
        minWidth: 280,
        maxWidth: 420,
      }}
    >
      {/* Gold accent bar top */}
      <div className="h-1 w-full" style={{ background: 'linear-gradient(to right, #b45309, #f59e0b, #b45309)' }} />

      <div className="p-3">
        {/* Header row */}
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3
              className="text-[15px] font-bold uppercase tracking-wider leading-tight"
              style={{ color: '#f59e0b', fontFamily: 'Georgia, serif', textShadow: '0 0 20px #b4530940' }}
            >
              {m.name}
            </h3>
            <p className="text-[10px] italic" style={{ color: '#a16207' }}>
              {m.size} {m.type}{m.alignment ? `, ${m.alignment}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
              style={{ color, borderColor: `${color}60`, background: `${color}15` }}
            >
              CR {m.cr}
            </span>
            {onClose && (
              <button type="button" onClick={onClose} className="text-xs text-[var(--color-text-muted)] hover:text-white transition">✕</button>
            )}
          </div>
        </div>

        <Divider />

        {/* AC / HP / Speed */}
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]" style={{ color: '#cbd5e1' }}>
          <span>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>AC</span>{' '}
            {m.ac}{m.acNotes ? ` (${m.acNotes})` : ''}
          </span>
          <span>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>HP</span>{' '}
            {m.hpAverage}{m.hpFormula ? ` (${m.hpFormula})` : ''}
          </span>
          <span>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>Speed</span>{' '}
            {Object.entries(m.speed).map(([k, v]) => `${k} ${v}ft`).join(', ')}
          </span>
        </div>

        <Divider />

        {/* Ability scores grid */}
        <div className="grid grid-cols-6 gap-1 text-center">
          {ABILITY_LABELS.map((label, i) => {
            const key = ABILITY_KEYS[i]!;
            const score = m[key] as number;
            return (
              <div key={label} className="flex flex-col">
                <span className="text-[9px] font-bold uppercase tracking-widest" style={{ color: '#b45309' }}>
                  {label}
                </span>
                <span className="text-[13px] font-bold" style={{ color: '#f8fafc' }}>{score}</span>
                <span className="text-[10px]" style={{ color: '#94a3b8' }}>{abilityMod(score)}</span>
              </div>
            );
          })}
        </div>

        <Divider />

        {/* Combat details */}
        <div className="space-y-0.5 text-[11px]" style={{ color: '#cbd5e1' }}>
          {Object.keys(m.savingThrows).length > 0 && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Saving Throws</span>{' '}
              {Object.entries(m.savingThrows).map(([k, v]) =>
                `${k.charAt(0).toUpperCase() + k.slice(1, 3)} ${signedMod(v)}`
              ).join(', ')}
            </p>
          )}
          {Object.keys(m.skills).length > 0 && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Skills</span>{' '}
              {Object.entries(m.skills).map(([k, v]) =>
                `${k.charAt(0).toUpperCase() + k.slice(1)} ${signedMod(v)}`
              ).join(', ')}
            </p>
          )}
          {m.damageResistances.length > 0 && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Damage Resistances</span>{' '}
              {m.damageResistances.join('; ')}
            </p>
          )}
          {m.damageImmunities.length > 0 && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Damage Immunities</span>{' '}
              {m.damageImmunities.join('; ')}
            </p>
          )}
          {m.conditionImmunities.length > 0 && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Condition Immunities</span>{' '}
              {m.conditionImmunities.join(', ')}
            </p>
          )}
          {m.senses && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Senses</span>{' '}
              {m.senses}
            </p>
          )}
          {m.languages && (
            <p>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>Languages</span>{' '}
              {m.languages}
            </p>
          )}
        </div>

        {/* Traits */}
        {m.traits.length > 0 && (
          <>
            <Divider />
            {m.traits.map((t, i) => (
              <ActionBlock key={i} name={t.name} desc={t.desc} />
            ))}
          </>
        )}

        {/* Actions */}
        {m.actions.length > 0 && (
          <>
            <Divider />
            <SectionTitle>Actions</SectionTitle>
            {m.actions.map((a, i) => (
              <ActionBlock key={i} name={a.name} desc={a.desc} attackBonus={a.attackBonus} damage={a.damage} />
            ))}
          </>
        )}

        {/* Bonus Actions */}
        {m.bonusActions.length > 0 && (
          <>
            <Divider />
            <SectionTitle>Bonus Actions</SectionTitle>
            {m.bonusActions.map((a, i) => (
              <ActionBlock key={i} name={a.name} desc={a.desc} />
            ))}
          </>
        )}

        {/* Reactions */}
        {m.reactions.length > 0 && (
          <>
            <Divider />
            <SectionTitle>Reactions</SectionTitle>
            {m.reactions.map((r, i) => (
              <ActionBlock key={i} name={r.name} desc={r.desc} />
            ))}
          </>
        )}

        {/* Legendary Actions */}
        {m.legendaryActions.length > 0 && (
          <>
            <Divider />
            <SectionTitle>Legendary Actions</SectionTitle>
            {m.legendaryActions.map((la, i) => (
              <ActionBlock key={i} name={la.name} desc={la.desc} />
            ))}
          </>
        )}

        {/* Add to map button */}
        {showAddToMap && onAddToMap && (
          <>
            <Divider />
            <button
              type="button"
              onClick={() => onAddToMap(srdMonster ?? rawMonster ?? {})}
              className="w-full rounded border py-1.5 text-xs font-semibold transition hover:opacity-90"
              style={{
                borderColor: '#b4530980',
                background: 'rgba(180,83,9,0.15)',
                color: '#f59e0b',
              }}
            >
              + Add to Map
            </button>
          </>
        )}
      </div>

      {/* Gold accent bar bottom */}
      <div className="h-0.5 w-full" style={{ background: 'linear-gradient(to right, transparent, #b45309, transparent)' }} />
    </div>
  );
}
