// ---------------------------------------------------------------------------
// useSpellManager — Derived spellcasting data for the SpellManager component
// ---------------------------------------------------------------------------
// Computes spell attack bonus, save DC, max prepared spells, highest spell
// level, total spell slots, ritual casting eligibility, and prep type for
// each spellcasting class.
// ---------------------------------------------------------------------------

import { useMemo } from 'react';
import {
  spellAttackBonus,
  spellSaveDC,
  maxPreparedSpellsForClass,
  highestSpellLevel,
  canRitualCast,
  getSpellPrepType,
  getSpellcastingAbility,
  getMulticlassSpellSlots,
  getWarlockSlots,
  maxCantripsKnown,
  abilityModifier,
} from '@nomenomen/shared';
import type { SpellPrepType } from '@nomenomen/shared';

// ── Types ──────────────────────────────────────────────────────────────────

export interface SpellManagerClassInfo {
  className: string;
  level: number;
  spellAttackBonus: number;
  spellSaveDC: number;
  spellcastingAbility: 'intelligence' | 'wisdom' | 'charisma' | null;
  maxPreparedSpells: number;
  maxCantrips: number;
  highestSpellLevel: number;
  canRitualCast: boolean;
  prepType: SpellPrepType;
}

export interface SpellManagerData {
  /** Per-class spellcasting info. */
  classes: SpellManagerClassInfo[];
  /** Combined multiclass spell slots (levels 1-9, non-zero only). */
  totalSpellSlots: Record<number, number>;
  /** Warlock pact slots (if character has Warlock levels). */
  warlockSlots: { slots: number; level: number } | null;
  /** Whether the character has any spellcasting capability. */
  isSpellcaster: boolean;
}

export interface UseSpellManagerProps {
  classes: Array<{ className: string; level: number }>;
  abilityScores: Record<string, number>;
  proficiencyBonus: number;
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useSpellManager({
  classes,
  abilityScores,
  proficiencyBonus: profBonus,
}: UseSpellManagerProps): SpellManagerData {
  return useMemo(() => {
    const classInfos: SpellManagerClassInfo[] = classes.map((cls) => {
      const ability = getSpellcastingAbility(cls.className);
      const abilityScore = ability ? (abilityScores[ability] ?? 10) : 10;
      const abilMod = abilityModifier(abilityScore);
      const prepType = getSpellPrepType(cls.className);

      return {
        className: cls.className,
        level: cls.level,
        spellAttackBonus: ability ? spellAttackBonus(abilityScore, profBonus) : 0,
        spellSaveDC: ability ? spellSaveDC(abilityScore, profBonus) : 0,
        spellcastingAbility: ability,
        maxPreparedSpells: maxPreparedSpellsForClass(cls.className, cls.level, abilMod),
        maxCantrips: maxCantripsKnown(cls.className, cls.level),
        highestSpellLevel: highestSpellLevel(cls.className, cls.level),
        canRitualCast: canRitualCast(cls.className),
        prepType,
      };
    });

    // Multiclass spell slots (excludes Warlock pact magic)
    const multiclassEntries = classes.map((cls) => ({
      name: cls.className,
      level: cls.level,
    }));
    const totalSpellSlots = getMulticlassSpellSlots(multiclassEntries);

    // Warlock pact slots
    const warlockClass = classes.find(
      (cls) => cls.className.toLowerCase() === 'warlock',
    );
    const warlockSlots = warlockClass
      ? getWarlockSlots(warlockClass.level)
      : null;

    const isSpellcaster = classInfos.some(
      (c) => c.prepType !== 'none' || c.highestSpellLevel > 0,
    );

    return {
      classes: classInfos,
      totalSpellSlots,
      warlockSlots,
      isSpellcaster,
    };
  }, [classes, abilityScores, profBonus]);
}
