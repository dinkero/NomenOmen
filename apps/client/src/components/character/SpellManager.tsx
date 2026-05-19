// ---------------------------------------------------------------------------
// SpellManager — Comprehensive spell management for the character sheet
// ---------------------------------------------------------------------------
// Displays spell slots, spellcasting info, cantrips, and levelled spells.
// Supports prepare/unprepare, casting (with slot usage), upcasting, ritual
// casting, and concentration tracking. Integrates with SpellPicker for
// adding new spells.
// ---------------------------------------------------------------------------

import { useState, useCallback, useMemo, Fragment } from 'react';
import { useSpellManager } from '../../hooks/useSpellManager';
import {
  useAddSpell,
  useUpdateSpell,
  useRemoveSpell,
  useCastSpell,
  useUpdateSpellSlot,
} from '../../hooks/useCharacters';
import { SpellCard } from '../content/SpellCard';
import { SpellPicker } from '../content/pickers/SpellPicker';

// ── Types ──────────────────────────────────────────────────────────────────

interface SpellEntry {
  id: string;
  spellId: string | null;
  spellName: string;
  spellLevel: number;
  prepared: boolean;
  alwaysPrepared: boolean;
  known: boolean;
  inSpellbook: boolean;
  sourceClassName?: string;
  /** Resolved SRD spell data for SpellCard display. */
  spellData?: {
    school: string;
    castingTime: string;
    range: string;
    components: string;
    material?: string;
    duration: string;
    concentration: boolean;
    ritual: boolean;
    description: string;
    higherLevel?: string;
    classes?: string[];
  };
}

export interface SpellManagerProps {
  characterId: string;
  campaignId?: string;
  classes: Array<{ className: string; level: number }>;
  abilityScores: {
    strength: number;
    dexterity: number;
    constitution: number;
    intelligence: number;
    wisdom: number;
    charisma: number;
  };
  proficiencyBonus: number;
  spells: SpellEntry[];
  spellSlots: Array<{
    slotLevel: number;
    total: number;
    used: number;
  }>;
  concentratingOn?: string | null;
}

// ── Constants ──────────────────────────────────────────────────────────────

const LEVEL_LABELS: Record<number, string> = {
  0: 'Cantrips',
  1: '1st Level',
  2: '2nd Level',
  3: '3rd Level',
  4: '4th Level',
  5: '5th Level',
  6: '6th Level',
  7: '7th Level',
  8: '8th Level',
  9: '9th Level',
};

const ABILITY_LABEL: Record<string, string> = {
  intelligence: 'INT',
  wisdom: 'WIS',
  charisma: 'CHA',
};

// ── Helpers ────────────────────────────────────────────────────────────────

function formatModifier(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

// ── Sub-components ─────────────────────────────────────────────────────────

/** Single spell slot pip — filled or empty, clickable. */
function SlotPip({
  filled,
  onClick,
  disabled,
}: {
  filled: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`
        w-5 h-5 rounded-full border-2 transition-all duration-150
        ${disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer hover:scale-110'}
        ${
          filled
            ? 'bg-[var(--color-primary)] border-[var(--color-primary)] shadow-[0_0_6px_var(--color-primary)]'
            : 'bg-transparent border-[var(--color-border)] hover:border-[var(--color-primary)]/60'
        }
      `}
      title={filled ? 'Click to expend slot' : 'Click to restore slot'}
      aria-label={filled ? 'Expend spell slot' : 'Restore spell slot'}
    />
  );
}

/** Spell slot row for a single spell level. */
function SpellSlotRow({
  level,
  total,
  used,
  onToggle,
}: {
  level: number;
  total: number;
  used: number;
  onToggle: (newUsed: number) => void;
}) {
  if (total === 0) return null;

  const remaining = total - used;
  const pips: boolean[] = [];
  for (let i = 0; i < total; i++) {
    pips.push(i < remaining); // true = filled (available)
  }

  return (
    <div className="flex items-center gap-3 py-1">
      <span className="text-xs font-semibold text-[var(--color-text-muted)] w-8 shrink-0 text-right">
        {level}
      </span>
      <div className="flex items-center gap-1.5 flex-wrap">
        {pips.map((filled, idx) => (
          <SlotPip
            key={idx}
            filled={filled}
            onClick={() => {
              if (filled) {
                // Expend slot: increase used by 1
                onToggle(used + 1);
              } else {
                // Restore slot: decrease used by 1
                onToggle(used - 1);
              }
            }}
          />
        ))}
      </div>
      <span className="text-xs text-[var(--color-text-muted)] ml-auto">
        {remaining}/{total}
      </span>
    </div>
  );
}

/** Spell row within a level group. */
function SpellRow({
  spell,
  isConcentrating,
  prepType,
  onPrepareToggle,
  onCast,
  onRemove,
  onSelect,
  canRitual,
  maxSlotLevel,
}: {
  spell: SpellEntry;
  isConcentrating: boolean;
  prepType: string;
  onPrepareToggle: () => void;
  onCast: (slotLevel?: number) => void;
  onRemove: () => void;
  onSelect: () => void;
  canRitual: boolean;
  maxSlotLevel: number;
}) {
  const [showUpcast, setShowUpcast] = useState(false);
  const isCantrip = spell.spellLevel === 0;
  const isConcentrationSpell = spell.spellData?.concentration ?? false;
  const isRitualSpell = spell.spellData?.ritual ?? false;
  const canCastAsRitual = canRitual && isRitualSpell;

  // Determine if spell is "active" (prepared, known, or always prepared)
  const isActive = spell.alwaysPrepared || spell.prepared || spell.known;

  // Upcast options: from spell level to max slot level
  const upcastOptions: number[] = [];
  if (!isCantrip) {
    for (let lvl = spell.spellLevel; lvl <= maxSlotLevel; lvl++) {
      upcastOptions.push(lvl);
    }
  }

  return (
    <div
      className={`
        group flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-150
        ${
          isActive
            ? 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/40'
            : 'border-[var(--color-border)]/40 bg-[var(--color-surface)]/50 opacity-60'
        }
      `}
    >
      {/* Prepare checkbox (for prepared/spellbook casters) */}
      {(prepType === 'prepared' || prepType === 'spellbook') && !spell.alwaysPrepared && !isCantrip && (
        <button
          type="button"
          onClick={onPrepareToggle}
          className={`
            w-4 h-4 rounded border flex items-center justify-center shrink-0 transition
            ${
              spell.prepared
                ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                : 'border-[var(--color-border)] hover:border-[var(--color-primary)]/60'
            }
          `}
          title={spell.prepared ? 'Unprepare spell' : 'Prepare spell'}
        >
          {spell.prepared && (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="white">
              <path d="M8.5 2.5L4 7L1.5 4.5" stroke="white" strokeWidth="2" fill="none" />
            </svg>
          )}
        </button>
      )}

      {/* Always-prepared indicator */}
      {spell.alwaysPrepared && !isCantrip && (
        <span
          className="w-4 h-4 rounded flex items-center justify-center shrink-0 text-[9px]"
          style={{ background: 'rgba(212, 160, 23, 0.2)', color: '#e8c44a' }}
          title="Always prepared"
        >
          A
        </span>
      )}

      {/* Spell name & badges */}
      <button
        type="button"
        onClick={onSelect}
        className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
      >
        <span className="text-sm font-medium truncate">{spell.spellName}</span>
        {isConcentrationSpell && (
          <span
            className="inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase shrink-0"
            style={{ background: 'rgba(128, 64, 192, 0.2)', color: '#a870e0' }}
          >
            C
          </span>
        )}
        {isRitualSpell && (
          <span
            className="inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase shrink-0"
            style={{ background: 'rgba(212, 160, 23, 0.2)', color: '#e8c44a' }}
          >
            R
          </span>
        )}
        {isConcentrating && (
          <span
            className="inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase shrink-0 animate-pulse"
            style={{ background: 'rgba(128, 64, 192, 0.3)', color: '#c090ff' }}
          >
            ACTIVE
          </span>
        )}
      </button>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {/* Cast button */}
        {isActive && (
          <>
            {isCantrip ? (
              <button
                type="button"
                onClick={() => onCast()}
                className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wide
                  bg-[var(--color-primary)]/20 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/30 transition"
              >
                Cast
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (upcastOptions.length <= 1) {
                      onCast(spell.spellLevel);
                    } else {
                      setShowUpcast(!showUpcast);
                    }
                  }}
                  className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wide
                    bg-[var(--color-primary)]/20 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/30 transition"
                >
                  Cast{upcastOptions.length > 1 ? ' \u25BE' : ''}
                </button>
                {showUpcast && (
                  <div className="absolute right-0 top-full mt-1 z-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg shadow-lg py-1 min-w-[100px]">
                    {upcastOptions.map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => {
                          onCast(lvl);
                          setShowUpcast(false);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
                      >
                        {lvl === spell.spellLevel ? `${lvl}${ordinal(lvl)} level` : `Upcast: ${lvl}${ordinal(lvl)}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Ritual cast button */}
        {canCastAsRitual && isActive && !isCantrip && (
          <button
            type="button"
            onClick={() => onCast()} // Ritual doesn't consume a slot
            className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wide
              bg-amber-900/20 text-amber-300 hover:bg-amber-900/30 transition"
            title="Cast as ritual (no spell slot)"
          >
            Ritual
          </button>
        )}

        {/* Remove button */}
        <button
          type="button"
          onClick={onRemove}
          className="p-1 rounded text-[var(--color-text-muted)] hover:text-red-400 hover:bg-red-900/20 transition"
          title="Remove spell"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M3.17 3.17a.5.5 0 0 1 .71 0L6 5.29l2.12-2.12a.5.5 0 0 1 .71.71L6.71 6l2.12 2.12a.5.5 0 0 1-.71.71L6 6.71 3.88 8.83a.5.5 0 0 1-.71-.71L5.29 6 3.17 3.88a.5.5 0 0 1 0-.71z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function ordinal(n: number): string {
  if (n === 1) return 'st';
  if (n === 2) return 'nd';
  if (n === 3) return 'rd';
  return 'th';
}

// ── Main Component ─────────────────────────────────────────────────────────

export function SpellManager({
  characterId,
  campaignId,
  classes,
  abilityScores,
  proficiencyBonus,
  spells,
  spellSlots,
  concentratingOn,
}: SpellManagerProps) {
  // Derived spell data
  const spellData = useSpellManager({
    classes,
    abilityScores,
    proficiencyBonus,
  });

  // Mutations
  const addSpell = useAddSpell(characterId);
  const updateSpell = useUpdateSpell(characterId);
  const removeSpell = useRemoveSpell(characterId);
  const castSpell = useCastSpell(characterId);
  const updateSlot = useUpdateSpellSlot(characterId);

  // Local state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedSpell, setSelectedSpell] = useState<SpellEntry | null>(null);
  const [pickerClassFilter, setPickerClassFilter] = useState<string | undefined>(undefined);

  // Computed: group spells by level
  const spellsByLevel = useMemo(() => {
    const groups: Record<number, SpellEntry[]> = {};
    for (let lvl = 0; lvl <= 9; lvl++) groups[lvl] = [];
    for (const spell of spells) {
      const lvl = spell.spellLevel;
      if (groups[lvl]) {
        groups[lvl]!.push(spell);
      }
    }
    // Sort each group alphabetically
    for (const lvl of Object.keys(groups)) {
      groups[Number(lvl)]!.sort((a, b) => a.spellName.localeCompare(b.spellName));
    }
    return groups;
  }, [spells]);

  // Slot map for quick lookup
  const slotMap = useMemo(() => {
    const map: Record<number, { total: number; used: number }> = {};
    for (const s of spellSlots) {
      map[s.slotLevel] = { total: s.total, used: s.used };
    }
    return map;
  }, [spellSlots]);

  // Max slot level available (for upcast options)
  const maxSlotLevel = useMemo(() => {
    let max = 0;
    for (const s of spellSlots) {
      if (s.total > 0 && s.slotLevel > max) max = s.slotLevel;
    }
    return max;
  }, [spellSlots]);

  // Primary caster class info (first class with spellcasting)
  const primaryCaster = spellData.classes.find((c) => c.prepType !== 'none');

  // Prepared spell count
  const preparedCount = useMemo(
    () => spells.filter((s) => s.prepared && s.spellLevel > 0).length,
    [spells],
  );
  const cantripCount = useMemo(
    () => spells.filter((s) => s.spellLevel === 0).length,
    [spells],
  );

  // Handlers
  const handleToggleSlot = useCallback(
    (slotLevel: number, newUsed: number) => {
      updateSlot.mutate({ slotLevel, used: Math.max(0, newUsed) });
    },
    [updateSlot],
  );

  const handlePrepareToggle = useCallback(
    (spell: SpellEntry) => {
      updateSpell.mutate({
        spellId: spell.id,
        input: { prepared: !spell.prepared },
      });
    },
    [updateSpell],
  );

  const handleCast = useCallback(
    (spellId: string, slotLevel?: number) => {
      castSpell.mutate({ spellId, slotLevel });
    },
    [castSpell],
  );

  const handleRemove = useCallback(
    (spellId: string) => {
      removeSpell.mutate(spellId);
      if (selectedSpell?.id === spellId) setSelectedSpell(null);
    },
    [removeSpell, selectedSpell],
  );

  const handleAddSpell = useCallback(
    (spell: { id: string; name: string; data: Record<string, unknown> }) => {
      addSpell.mutate({
        spellId: spell.id,
        known: true,
        prepared: false,
      });
    },
    [addSpell],
  );

  const handleOpenPicker = useCallback(
    (classFilter?: string) => {
      setPickerClassFilter(classFilter?.toLowerCase());
      setPickerOpen(true);
    },
    [],
  );

  if (!spellData.isSpellcaster) {
    return (
      <div className="p-6 text-center text-[var(--color-text-muted)]">
        <p className="text-sm">This character has no spellcasting ability.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── Section 1: Spellcasting Info ─────────────────────────────── */}
      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-3">
          Spellcasting
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {spellData.classes
            .filter((c) => c.prepType !== 'none')
            .map((cls) => (
              <div
                key={cls.className}
                className="rounded-md border border-[var(--color-border)]/60 bg-[var(--color-surface-alt)]/50 p-3"
              >
                <div className="text-xs font-semibold text-[var(--color-primary)] mb-2">
                  {cls.className}
                  {cls.spellcastingAbility && (
                    <span className="ml-1 text-[var(--color-text-muted)] font-normal">
                      ({ABILITY_LABEL[cls.spellcastingAbility] ?? cls.spellcastingAbility})
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--color-text-muted)]">Spell Attack</span>
                    <span className="font-semibold">{formatModifier(cls.spellAttackBonus)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--color-text-muted)]">Save DC</span>
                    <span className="font-semibold">{cls.spellSaveDC}</span>
                  </div>
                  {cls.prepType === 'prepared' || cls.prepType === 'spellbook' ? (
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--color-text-muted)]">Prepared</span>
                      <span className="font-semibold">
                        {preparedCount}/{cls.maxPreparedSpells}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--color-text-muted)]">Cantrips</span>
                    <span className="font-semibold">
                      {cantripCount}/{cls.maxCantrips}
                    </span>
                  </div>
                  {cls.canRitualCast && (
                    <div className="text-[10px] text-amber-400/80 mt-1">Ritual Casting</div>
                  )}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* ── Section 2: Spell Slot Tracker ────────────────────────────── */}
      {spellSlots.some((s) => s.total > 0) && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Spell Slots
          </h3>
          <div className="space-y-0.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
              const slot = slotMap[lvl];
              if (!slot || slot.total === 0) return null;
              return (
                <SpellSlotRow
                  key={lvl}
                  level={lvl}
                  total={slot.total}
                  used={slot.used}
                  onToggle={(newUsed) => handleToggleSlot(lvl, newUsed)}
                />
              );
            })}
          </div>

          {/* Warlock Pact Slots (separate) */}
          {spellData.warlockSlots && spellData.warlockSlots.slots > 0 && (
            <div className="mt-3 pt-3 border-t border-[var(--color-border)]/50">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-400/80 mb-1">
                Pact Slots (Level {spellData.warlockSlots.level})
              </div>
              <SpellSlotRow
                level={spellData.warlockSlots.level}
                total={spellData.warlockSlots.slots}
                used={slotMap[spellData.warlockSlots.level]?.used ?? 0}
                onToggle={(newUsed) => handleToggleSlot(spellData.warlockSlots!.level, newUsed)}
              />
            </div>
          )}
        </div>
      )}

      {/* ── Section 3: Concentration Tracker ─────────────────────────── */}
      {concentratingOn && (
        <div
          className="rounded-lg border px-4 py-3 flex items-center gap-2"
          style={{
            borderColor: 'rgba(128, 64, 192, 0.4)',
            background: 'rgba(128, 64, 192, 0.08)',
          }}
        >
          <span className="text-purple-400 text-sm animate-pulse">\u25CF</span>
          <span className="text-xs font-semibold text-purple-300">Concentrating on:</span>
          <span className="text-sm font-medium">{concentratingOn}</span>
        </div>
      )}

      {/* ── Section 4: Cantrips ──────────────────────────────────────── */}
      {(spellsByLevel[0]?.length ?? 0) > 0 && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            {LEVEL_LABELS[0]}
          </h3>
          <div className="space-y-1">
            {spellsByLevel[0]!.map((spell) => (
              <SpellRow
                key={spell.id}
                spell={spell}
                isConcentrating={concentratingOn === spell.spellName}
                prepType={primaryCaster?.prepType ?? 'none'}
                onPrepareToggle={() => handlePrepareToggle(spell)}
                onCast={(slotLevel) => handleCast(spell.id, slotLevel)}
                onRemove={() => handleRemove(spell.id)}
                onSelect={() => setSelectedSpell(selectedSpell?.id === spell.id ? null : spell)}
                canRitual={primaryCaster?.canRitualCast ?? false}
                maxSlotLevel={maxSlotLevel}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Section 5: Spells by Level ──────────────────────────────── */}
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
        const group = spellsByLevel[lvl];
        if (!group || group.length === 0) return null;
        const slot = slotMap[lvl];
        const remaining = slot ? slot.total - slot.used : 0;

        return (
          <div
            key={lvl}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                {LEVEL_LABELS[lvl]}
              </h3>
              {slot && slot.total > 0 && (
                <span className="text-[10px] text-[var(--color-text-muted)]">
                  {remaining} slot{remaining !== 1 ? 's' : ''} remaining
                </span>
              )}
            </div>
            <div className="space-y-1">
              {group.map((spell) => (
                <SpellRow
                  key={spell.id}
                  spell={spell}
                  isConcentrating={concentratingOn === spell.spellName}
                  prepType={primaryCaster?.prepType ?? 'none'}
                  onPrepareToggle={() => handlePrepareToggle(spell)}
                  onCast={(slotLevel) => handleCast(spell.id, slotLevel)}
                  onRemove={() => handleRemove(spell.id)}
                  onSelect={() => setSelectedSpell(selectedSpell?.id === spell.id ? null : spell)}
                  canRitual={primaryCaster?.canRitualCast ?? false}
                  maxSlotLevel={maxSlotLevel}
                />
              ))}
            </div>
          </div>
        );
      })}

      {/* ── Section 6: Selected Spell Detail ─────────────────────────── */}
      {selectedSpell?.spellData && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-alt)]/30 p-4">
          <SpellCard
            spell={{
              name: selectedSpell.spellName,
              level: selectedSpell.spellLevel,
              school: selectedSpell.spellData.school,
              castingTime: selectedSpell.spellData.castingTime,
              range: selectedSpell.spellData.range,
              components: selectedSpell.spellData.components,
              material: selectedSpell.spellData.material,
              duration: selectedSpell.spellData.duration,
              concentration: selectedSpell.spellData.concentration,
              ritual: selectedSpell.spellData.ritual,
              description: selectedSpell.spellData.description,
              higherLevel: selectedSpell.spellData.higherLevel,
              classes: selectedSpell.spellData.classes,
            }}
          />
        </div>
      )}

      {/* ── Section 7: Add Spells Button ─────────────────────────────── */}
      <div className="flex flex-wrap gap-2">
        {spellData.classes
          .filter((c) => c.prepType !== 'none')
          .map((cls) => (
            <button
              key={cls.className}
              type="button"
              onClick={() => handleOpenPicker(cls.className)}
              className="
                flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed
                border-[var(--color-border)] hover:border-[var(--color-primary)]/60
                hover:bg-[var(--color-surface-alt)] transition text-sm
                text-[var(--color-text-muted)] hover:text-[var(--color-text)]
              "
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                <path d="M7 1.5a.5.5 0 0 1 .5.5v4.5H12a.5.5 0 0 1 0 1H7.5V12a.5.5 0 0 1-1 0V7.5H2a.5.5 0 0 1 0-1h4.5V2a.5.5 0 0 1 .5-.5z" />
              </svg>
              Add {cls.className} Spell
            </button>
          ))}
      </div>

      {/* ── SpellPicker Modal ────────────────────────────────────────── */}
      {campaignId && (
        <SpellPicker
          campaignId={campaignId}
          isOpen={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onSelect={handleAddSpell}
          classFilter={pickerClassFilter}
          maxLevel={primaryCaster?.highestSpellLevel}
        />
      )}
    </div>
  );
}
