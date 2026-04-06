// ---------------------------------------------------------------------------
// RightPanel — floating overlay: sheet / inventory / spells — Phase 2
//
// Previously a fixed right sidebar; now a floating, draggable, dismissible
// overlay panel rendered on top of the map canvas.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { RightPanelTab } from './types';
import { FloatingPanel } from './FloatingPanel';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
} from '../../types';
import { ABILITY_NAMES, ABILITY_LABELS, abilityModifier } from '@nomenomen/shared';
import { formatModifier } from '../../utils/format';

// ── Types ────────────────────────────────────────────────────────────────────

interface RightPanelProps {
  character?: Character;
  abilityScores?: CharacterAbilityScores;
  classes?: CharacterClass[];
  /** Whether the current user is the DM — adjusts messaging and header label. */
  isDm?: boolean;
  /** Called when the panel's × button is clicked (to close the overlay). */
  onClose?: () => void;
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
  isDm = false,
  onClose,
}: RightPanelProps) {
  const [activeTab, setActiveTab] = useState<RightPanelTab>('sheet');

  // DM panel label says "Party Sheet"; player panel says "Character Sheet"
  // (the GameplayHud already serves as the "My Character" compact overlay)
  const panelLabel = isDm ? 'Party Sheet' : 'Character Sheet';
  const panelIcon = isDm ? '📜' : '🧙';

  // Position: right side of viewport, just below the top bar
  const defaultPos = { x: typeof window !== 'undefined' ? window.innerWidth - 288 : 600, y: 60 };

  return (
    <FloatingPanel
      title={panelLabel}
      icon={panelIcon}
      width={272}
      defaultPosition={defaultPos}
      onClose={onClose ?? (() => {})}
    >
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

      {/* Tab content — scrollable area */}
      <div className="max-h-[calc(100vh-200px)] overflow-y-auto">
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
    </FloatingPanel>
  );
}
