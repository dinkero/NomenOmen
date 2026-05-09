// ---------------------------------------------------------------------------
// Race defaults — Character Creator automation
// Provides speed, size, and darkvision for all supported races.
// ---------------------------------------------------------------------------

export interface RaceDefaults {
  speed: number;
  size: 'Tiny' | 'Small' | 'Medium' | 'Large';
  darkvision: number;
}

/**
 * Default race attributes used during character creation to auto-populate
 * speed, size, and darkvision when a race is selected.
 *
 * Includes base races (from constants/races.ts) plus subraces and
 * expanded-content races supported by the creator wizard.
 */
export const RACE_DEFAULTS: Record<string, RaceDefaults> = {
  // ── Core SRD races ────────────────────────────────────────────────────────
  Human: { speed: 30, size: 'Medium', darkvision: 0 },
  Dwarf: { speed: 25, size: 'Medium', darkvision: 60 },
  Elf: { speed: 30, size: 'Medium', darkvision: 60 },
  Gnome: { speed: 25, size: 'Small', darkvision: 60 },
  'Half-Elf': { speed: 30, size: 'Medium', darkvision: 60 },
  'Half-Orc': { speed: 30, size: 'Medium', darkvision: 60 },
  Halfling: { speed: 25, size: 'Small', darkvision: 0 },
  Tiefling: { speed: 30, size: 'Medium', darkvision: 60 },
  Dragonborn: { speed: 30, size: 'Medium', darkvision: 0 },

  // ── Elf subraces ──────────────────────────────────────────────────────────
  'High Elf': { speed: 30, size: 'Medium', darkvision: 60 },
  'Wood Elf': { speed: 35, size: 'Medium', darkvision: 60 },
  'Dark Elf (Drow)': { speed: 30, size: 'Medium', darkvision: 120 },

  // ── Dwarf subraces ────────────────────────────────────────────────────────
  'Hill Dwarf': { speed: 25, size: 'Medium', darkvision: 60 },
  'Mountain Dwarf': { speed: 25, size: 'Medium', darkvision: 60 },

  // ── Halfling subraces ─────────────────────────────────────────────────────
  Lightfoot: { speed: 25, size: 'Small', darkvision: 0 },
  Stout: { speed: 25, size: 'Small', darkvision: 0 },

  // ── Gnome subraces ────────────────────────────────────────────────────────
  'Forest Gnome': { speed: 25, size: 'Small', darkvision: 60 },
  'Rock Gnome': { speed: 25, size: 'Small', darkvision: 60 },

  // ── Expanded races ────────────────────────────────────────────────────────
  Aasimar: { speed: 30, size: 'Medium', darkvision: 60 },
  Tabaxi: { speed: 30, size: 'Medium', darkvision: 60 },
  Firbolg: { speed: 30, size: 'Medium', darkvision: 60 },
  Goliath: { speed: 30, size: 'Medium', darkvision: 0 },
  Kenku: { speed: 30, size: 'Medium', darkvision: 0 },
  Lizardfolk: { speed: 30, size: 'Medium', darkvision: 0 },
  Triton: { speed: 30, size: 'Medium', darkvision: 60 },
  'Yuan-Ti Pureblood': { speed: 30, size: 'Medium', darkvision: 60 },
  Tortle: { speed: 30, size: 'Medium', darkvision: 0 },
  Githyanki: { speed: 30, size: 'Medium', darkvision: 0 },
  Githzerai: { speed: 30, size: 'Medium', darkvision: 0 },
  Bugbear: { speed: 30, size: 'Medium', darkvision: 60 },
  Goblin: { speed: 30, size: 'Small', darkvision: 60 },
  Hobgoblin: { speed: 30, size: 'Medium', darkvision: 60 },
  Kobold: { speed: 30, size: 'Small', darkvision: 60 },
  Orc: { speed: 30, size: 'Medium', darkvision: 60 },
  Satyr: { speed: 35, size: 'Medium', darkvision: 0 },
  Fairy: { speed: 30, size: 'Small', darkvision: 0 },
  Harengon: { speed: 30, size: 'Medium', darkvision: 0 },
  Owlfolk: { speed: 25, size: 'Medium', darkvision: 120 },
  'Leonin': { speed: 35, size: 'Medium', darkvision: 0 },
  Loxodon: { speed: 30, size: 'Medium', darkvision: 0 },
  Minotaur: { speed: 30, size: 'Medium', darkvision: 0 },
  Simic: { speed: 30, size: 'Medium', darkvision: 0 },
  Vedalken: { speed: 30, size: 'Medium', darkvision: 0 },
} as const;

/**
 * Get the defaults for a given race or subrace name.
 * Falls back to generic Medium / 30ft / no darkvision if unknown.
 */
export function getRaceDefaults(raceName: string): RaceDefaults {
  return RACE_DEFAULTS[raceName] ?? { speed: 30, size: 'Medium', darkvision: 0 };
}
