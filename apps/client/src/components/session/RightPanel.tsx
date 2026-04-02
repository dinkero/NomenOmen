// ---------------------------------------------------------------------------
// RightPanel — collapsible right sidebar: sheet / inventory / spells — Milestones 3-4
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { RightPanelTab } from './types';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
} from '../../types';
import { ABILITY_NAMES, ABILITY_LABELS, abilityModifier } from '@baldur/shared';
import { formatModifier } from '../../utils/format';

// ── Types ────────────────────────────────────────────────────────────────────

interface RightPanelProps {
  character?: Character;
  abilityScores?: CharacterAbilityScores;
  classes?: CharacterClass[];
  /** Start collapsed. */
  defaultCollapsed?: boolean;
  /** Whether the current user is the DM — adjusts messaging and header label. */
  isDm?: boolean;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5">
      <span className="text-sm font-bold text-[var(--color-text)]">{value}</span>
      <span className="text-[9px] uppercase tracking-wide text-[var(--color-text-muted)]">
        {label}
      </span>
    </div>
  );
}

function AbilityRow({
  name,
  score,
}: {
  name: string;
  score: number;
}) {
  const mod = abilityModifier(score);
  return (
    <div className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-[var(--color-surface-alt)]">
      <span className="font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
        {name.slice(0, 3)}
      </span>
      <div className="flex items-center gap-2">
        <span className="w-5 text-center text-[var(--color-text)]">{score}</span>
        <span
          className={`w-7 text-right font-semibold ${
            mod >= 0 ? 'text-green-400' : 'text-red-400'
          }`}
        >
          {formatModifier(mod)}
        </span>
      </div>
    </div>
  );
}

// ── Sheet tab ─────────────────────────────────────────────────────────────────

function SheetTab({
  character,
  abilityScores,
  classes,
  isDm = false,
}: {
  character?: Character;
  abilityScores?: CharacterAbilityScores;
  classes?: CharacterClass[];
  isDm?: boolean;
}) {
  if (!character) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center px-3">
        <span className="text-2xl">📜</span>
        <p className="text-xs text-[var(--color-text-muted)]">
          {isDm
            ? 'Select a party member to view their sheet.'
            : 'Your character sheet will appear here once your token is on the map.'}
        </p>
      </div>
    );
  }

  const primaryClass = classes?.[0];
  const classLabel = primaryClass
    ? `${primaryClass.className}${primaryClass.subclassName ? ` (${primaryClass.subclassName})` : ''} ${primaryClass.level}`
    : '—';

  return (
    <div className="flex flex-col gap-3 overflow-y-auto px-3 py-2">
      {/* Identity */}
      <div className="flex items-center gap-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-surface-alt)] text-sm font-bold text-[var(--color-primary)]">
          {character.portraitUrl ? (
            <img
              src={character.portraitUrl}
              alt={character.name}
              className="h-full w-full object-cover"
            />
          ) : (
            character.name.charAt(0).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{character.name}</div>
          <div className="truncate text-[10px] text-[var(--color-text-muted)]">
            {character.race ?? '—'} · {classLabel}
          </div>
        </div>
      </div>

      {/* Key stats */}
      <div className="grid grid-cols-3 gap-1.5">
        <StatBox label="HP" value={`${character.hitPointsCurrent}/${character.hitPointsMax}`} />
        <StatBox label="AC" value={character.armorClass} />
        <StatBox label="Speed" value={`${character.speed.walk ?? 30}ft`} />
        <StatBox label="Init" value={formatModifier(character.initiativeBonus)} />
        <StatBox label="Prof" value={`+${character.proficiencyBonus}`} />
        <StatBox label="Temp HP" value={character.hitPointsTemp} />
      </div>

      {/* HP bar */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--color-text-muted)]">
          <span>Hit Points</span>
          <span>
            {character.hitPointsCurrent} / {character.hitPointsMax}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
          <div
            className={`h-full rounded-full transition-all ${
              character.hitPointsCurrent / character.hitPointsMax > 0.5
                ? 'bg-green-500'
                : character.hitPointsCurrent / character.hitPointsMax > 0.25
                  ? 'bg-yellow-400'
                  : 'bg-red-500'
            }`}
            style={{
              width: `${Math.min(100, (character.hitPointsCurrent / character.hitPointsMax) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Ability scores */}
      {abilityScores && (
        <div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
            Ability Scores
          </div>
          <div className="flex flex-col gap-0.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
            {ABILITY_NAMES.map((ab) => (
              <AbilityRow
                key={ab}
                name={ABILITY_LABELS[ab]}
                score={abilityScores[ab]}
              />
            ))}
          </div>
        </div>
      )}

      {/* Notes */}
      {character.notes && (
        <div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
            Notes
          </div>
          <p className="whitespace-pre-wrap rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text-muted)]">
            {character.notes}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Inventory tab (placeholder) ───────────────────────────────────────────────

function InventoryTab({ character, isDm = false }: { character?: Character; isDm?: boolean }) {
  if (!character) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 text-center">
        <span className="text-2xl">🎒</span>
        <p className="text-xs text-[var(--color-text-muted)]">
          {isDm
            ? 'Select a party member to view their inventory.'
            : 'Your inventory will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 py-4 text-center">
      <span className="text-2xl">🎒</span>
      <p className="text-xs text-[var(--color-text-muted)]">
        Inventory panel coming in a later milestone.
      </p>
      <p className="text-[10px] text-[var(--color-text-muted)] opacity-60">
        (Character: {character.name})
      </p>
    </div>
  );
}

// ── Spells tab (placeholder) ──────────────────────────────────────────────────

function SpellsTab({ character, isDm = false }: { character?: Character; isDm?: boolean }) {
  if (!character) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 text-center">
        <span className="text-2xl">✨</span>
        <p className="text-xs text-[var(--color-text-muted)]">
          {isDm
            ? 'Select a party member to view their spells.'
            : 'Your spellbook will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 py-4 text-center">
      <span className="text-2xl">✨</span>
      <p className="text-xs text-[var(--color-text-muted)]">
        Spell panel coming in a later milestone.
      </p>
      <p className="text-[10px] text-[var(--color-text-muted)] opacity-60">
        (Character: {character.name})
      </p>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

const TAB_LABELS: Record<RightPanelTab, string> = {
  sheet: '📜 Sheet',
  inventory: '🎒 Items',
  spells: '✨ Spells',
};

export function RightPanel({
  character,
  abilityScores,
  classes,
  defaultCollapsed = false,
  isDm = false,
}: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<RightPanelTab>('sheet');
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  // DM panel label says "Party Sheet"; player panel says "My Character"
  const panelLabel = isDm ? 'Party Sheet' : 'My Character';

  if (collapsed) {
    return (
      <div className="flex w-8 shrink-0 flex-col items-center border-l border-[var(--color-border)] bg-[var(--color-surface)]">
        <button
          onClick={() => setCollapsed(false)}
          title="Expand panel"
          className="mt-2 flex h-7 w-7 items-center justify-center rounded text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
        >
          ‹
        </button>
        {/* Rotated label */}
        <div
          className="mt-4 origin-center text-[9px] uppercase tracking-widest text-[var(--color-text-muted)]"
          style={{ writingMode: 'vertical-rl' }}
        >
          {panelLabel}
        </div>
      </div>
    );
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col overflow-hidden border-l border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* Header with role badge + collapse */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--color-border)] px-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
            {panelLabel}
          </span>
          {isDm && (
            <span className="rounded bg-[var(--color-primary)] bg-opacity-20 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
              DM
            </span>
          )}
        </div>
        <button
          onClick={() => setCollapsed(true)}
          title="Collapse panel"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
        >
          ›
        </button>
      </div>

      {/* Tab bar */}
      <div className="flex shrink-0 border-b border-[var(--color-border)]">
        {(Object.keys(TAB_LABELS) as RightPanelTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2 text-[10px] font-medium transition ${
              activeTab === tab
                ? 'border-b-2 border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === 'sheet' && (
          <SheetTab
            character={character}
            abilityScores={abilityScores}
            classes={classes}
            isDm={isDm}
          />
        )}
        {activeTab === 'inventory' && <InventoryTab character={character} isDm={isDm} />}
        {activeTab === 'spells' && <SpellsTab character={character} isDm={isDm} />}
      </div>
    </aside>
  );
}
