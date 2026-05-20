// ---------------------------------------------------------------------------
// Weapon Mastery Properties — D&D 5e 2024 — Phase D
// ---------------------------------------------------------------------------

export type WeaponMasteryType = 'cleave' | 'graze' | 'nick' | 'push' | 'sap' | 'slow' | 'topple' | 'vex';

export interface WeaponMasteryEffect {
  name: WeaponMasteryType;
  displayName: string;
  description: string;
  onHit: boolean;   // triggers on hit
  onMiss: boolean;  // triggers on miss
}

export const WEAPON_MASTERY_EFFECTS: Record<WeaponMasteryType, WeaponMasteryEffect> = {
  cleave: {
    name: 'cleave',
    displayName: 'Cleave',
    description: 'If you hit a creature with a melee attack, you can make an attack against a second creature within 5 feet of the first, using the same modifier. On hit, deal damage equal to the ability modifier used for the attack.',
    onHit: true,
    onMiss: false,
  },
  graze: {
    name: 'graze',
    displayName: 'Graze',
    description: 'If your attack misses, you still deal damage equal to your ability modifier to the target (minimum 0).',
    onHit: false,
    onMiss: true,
  },
  nick: {
    name: 'nick',
    displayName: 'Nick',
    description: 'When you make the extra attack of Two-Weapon Fighting, you can make it as part of the Attack action instead of as a Bonus Action. You can do so only once per turn.',
    onHit: true,
    onMiss: false,
  },
  push: {
    name: 'push',
    displayName: 'Push',
    description: 'If you hit a creature with this weapon, you can push the creature up to 10 feet straight away from you if it is Large or smaller.',
    onHit: true,
    onMiss: false,
  },
  sap: {
    name: 'sap',
    displayName: 'Sap',
    description: 'If you hit a creature with this weapon, that creature has Disadvantage on its next attack roll before the start of your next turn.',
    onHit: true,
    onMiss: false,
  },
  slow: {
    name: 'slow',
    displayName: 'Slow',
    description: "If you hit a creature with this weapon, that creature's Speed is reduced by 10 feet until the start of your next turn.",
    onHit: true,
    onMiss: false,
  },
  topple: {
    name: 'topple',
    displayName: 'Topple',
    description: 'If you hit a creature with this weapon, the creature must make a Constitution saving throw (DC = 8 + your proficiency bonus + the ability modifier used for the attack) or have the Prone condition.',
    onHit: true,
    onMiss: false,
  },
  vex: {
    name: 'vex',
    displayName: 'Vex',
    description: 'If you hit a creature with this weapon, you have Advantage on your next attack roll against that creature before the end of your next turn.',
    onHit: true,
    onMiss: false,
  },
};

/** Get mastery effect by name */
export function getWeaponMastery(mastery: string): WeaponMasteryEffect | undefined {
  return WEAPON_MASTERY_EFFECTS[mastery.toLowerCase() as WeaponMasteryType];
}

/** Calculate Topple DC */
export function toppleDC(proficiencyBonus: number, abilityModifier: number): number {
  return 8 + proficiencyBonus + abilityModifier;
}
